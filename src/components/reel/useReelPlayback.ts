import { useEffect, useRef, useState } from 'react';
import { useSocial } from '../../context/SocialContext';

const VISIBLE_RATIO = 0.7; // reel chiếm ≥ 70% khung nhìn mới coi là "đang được xem"
const COUNT_VIEW_AFTER_MS = 1000; // phát được 1 giây thì tính 1 lượt xem

/**
 * Tự phát / dừng video của một reel:
 * - IntersectionObserver báo khi reel vào / rời khung nhìn. Vào đủ 70% → phát; rời đi → dừng và tua về đầu.
 * - Phát được ~1 giây thì báo server tính 1 lượt xem (mỗi reel chỉ một lần).
 * - Trình duyệt có thể chặn tự phát → playing = false, người dùng bấm nút ▶ để phát.
 * Trả về: rootRef gắn vào khung reel, videoRef gắn vào thẻ <video>, playing, togglePlay (bấm để phát / dừng).
 */
export function useReelPlayback(reelId: string) {
  const { viewReel } = useSocial();
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const viewed = useRef(false);
  const [active, setActive] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Theo dõi reel có đang nằm trong khung nhìn không
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setActive(!!entry?.isIntersecting && entry.intersectionRatio >= VISIBLE_RATIO),
      { threshold: [0, VISIBLE_RATIO, 1] }
    );
    observer.observe(rootRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = videoRef.current!;
    if (!active) {
      video.pause();
      video.currentTime = 0;
      setPlaying(false);
      return;
    }
    const startPlaying = async () => {
      try {
        await video.play();
        setPlaying(true);
      } catch {
        setPlaying(false); // không phát được (vd trình duyệt chặn tự phát)
      }
    };
    startPlaying();
    if (viewed.current) return;
    const timer = setTimeout(() => {
      viewed.current = true;
      viewReel(reelId);
    }, COUNT_VIEW_AFTER_MS);
    return () => clearTimeout(timer); // lướt qua chưa đủ 1 giây thì không tính lượt xem
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi reel vào / rời khung nhìn; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [active, reelId]);

  const togglePlay = async () => {
    const video = videoRef.current!;
    if (video.paused) {
      try {
        await video.play();
        setPlaying(true);
      } catch {
        // không phát được thì giữ nguyên trạng thái tạm dừng
      }
      return;
    }
    video.pause();
    setPlaying(false);
  };

  return { rootRef, videoRef, playing, togglePlay };
}

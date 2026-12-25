import fs from 'fs';
import path from 'path';
import { topicIdByLabel, topicLabel } from '../server/utils/topics';
import { sample } from './seedRandom';

// Kho video ngắn THẬT cho dữ liệu mẫu: lấy từ Wikimedia Commons (giấy phép tự do), lưu sẵn trong db/seedVideos.json
// theo từng chủ đề ({ "du-lich": [{ url, title, seconds }, ...], ... }).
// Mỗi lần cần video thì lấy một video CHƯA DÙNG, ưu tiên đúng chủ đề của bài → các bài / reel không trùng video
// cho tới khi đã dùng hết kho (hết thì mới quay vòng lại từ đầu).

interface SeedVideo {
  url: string;
  title: string;
  seconds: number;
}

const VIDEOS_BY_TOPIC: Record<string, SeedVideo[]> = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'db', 'seedVideos.json'), 'utf8')
);
const ALL_VIDEOS = Object.values(VIDEOS_BY_TOPIC).flat();

/** Các video đã dùng (theo url). */
const used = new Set<string>();

/** Một video chưa dùng trong danh sách (chọn ngẫu nhiên), không còn thì trả về undefined. */
function unusedFrom(list: SeedVideo[]) {
  const unused = list.filter((video) => !used.has(video.url));
  if (unused.length === 0) return undefined;
  return sample(unused, 1)[0];
}

/** Lấy một video cho bài thuộc chủ đề `topicLabel` (vd "du lịch"); không có video đúng chủ đề thì lấy video bất kỳ chưa dùng. */
export function nextVideo(topicLabel?: string) {
  const topicId = topicLabel ? topicIdByLabel(topicLabel) : undefined;
  const topicVideos = (topicId && VIDEOS_BY_TOPIC[topicId]) || [];

  let video = unusedFrom(topicVideos) ?? unusedFrom(ALL_VIDEOS);
  if (!video) {
    // Đã dùng hết cả kho → bắt đầu vòng mới
    used.clear();
    video = unusedFrom(topicVideos) ?? unusedFrom(ALL_VIDEOS);
  }
  if (!video) throw new Error('db/seedVideos.json chưa có video nào');
  used.add(video.url);
  return video.url;
}

/** Chủ đề (nhãn chữ thường, vd "du lịch") của một video trong kho; video không có trong kho thì trả về undefined. */
export function videoTopic(url: string) {
  for (const [topicId, videos] of Object.entries(VIDEOS_BY_TOPIC)) {
    if (videos.some((video) => video.url === url)) return topicLabel(topicId).toLowerCase();
  }
  return undefined;
}

/** Tổng số video trong kho (để in ra cho biết). */
export const VIDEO_COUNT = ALL_VIDEOS.length;

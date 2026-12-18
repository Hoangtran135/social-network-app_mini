import { useEffect } from 'react';
import { getSocket } from '../../../utils/socket';
import { SocialStore } from '../store';
import { chatEvents } from './chatEvents';
import { contentEvents } from './contentEvents';
import { AccountActions, accountEvents } from './accountEvents';

// NHẬN SỰ KIỆN REALTIME từ server qua Socket.io.
// Cách hoạt động: server "phát" một sự kiện có tên (vd 'message:new') kèm dữ liệu; socket.on(tên, hàm) đăng ký hàm sẽ chạy
// mỗi khi sự kiện đó tới. Mỗi hàm cập nhật state tương ứng để màn hình đổi ngay khi người khác thay đổi dữ liệu,
// người dùng không cần tải lại trang. Các hàm được chia theo chủ đề:
//   chatEvents.ts    — tin nhắn, đang gõ, online / offline
//   contentEvents.ts — bài viết, bình luận, story
//   accountEvents.ts — thông báo, lời mời kết bạn, tài khoản bị khoá / đổi quyền
// Tên sự kiện khớp với chỗ server phát (tìm emitToUser / emitToUsers trong thư mục server/).

export function useRealtime(store: SocialStore, myId: string | undefined, account: AccountActions) {
  useEffect(() => {
    if (!myId) return; // chưa đăng nhập thì không nghe gì
    const socket = getSocket();
    const handlers = {
      ...chatEvents(store, myId, socket),
      ...contentEvents(store),
      ...accountEvents(store, account),
    };
    for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler);

    // Dọn dẹp khi đăng xuất / đổi tài khoản: gỡ các hàm đã đăng ký, để một sự kiện không bị xử lý nhiều lần
    return () => {
      for (const [event, handler] of Object.entries(handlers)) socket.off(event, handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- đăng ký sự kiện realtime một lần cho mỗi người đăng nhập; các hàm set của React không đổi
  }, [myId]);
}

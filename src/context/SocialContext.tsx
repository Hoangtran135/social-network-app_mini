import React, { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';
import { useSocialStore } from './social/store';
import { useHideBlockedUsers, useInitialLoad } from './social/effects';
import { useRealtime } from './social/realtime';
import { postsPart } from './social/posts';
import { commentsPart } from './social/comments';
import { storiesPart } from './social/stories';
import { friendsPart } from './social/friends';
import { chatPart } from './social/chat';
import { chatToolsPart } from './social/chatTools';
import { communityPart } from './social/community';
import { reelsPart } from './social/reels';
import { notificationsPart } from './social/notifications';

// "KHO DỮ LIỆU" CHÍNH CỦA FRONTEND: giữ bài viết, bình luận, story, bạn bè, tin nhắn, thông báo
// và cung cấp các hàm thao tác (đăng bài, bình luận, kết bạn, nhắn tin...). Mỗi hàm: gọi API → cập nhật state.
// Component nào cần thì gọi: const { posts, createPost } = useSocial();
//
// Code được chia theo từng phần trong thư mục ./social:
//   store.ts          toàn bộ state + hàm tiện ích dùng chung (toast, attempt, cập nhật bài viết...)
//   effects.ts        tải dữ liệu khi đăng nhập, ẩn người bị chặn
//   realtime/         nhận sự kiện Socket.io (tin nhắn mới, thông báo, bài viết được sửa...)
//   posts/ (loading.ts: tải bảng tin, actions.ts: đăng / sửa / xoá...), comments.ts, stories.ts, friends.ts, chat.ts, chatTools.ts,
//   community.ts, reels.ts, notifications.ts
//                     dữ liệu + hàm thao tác của từng phần

function useSocialState() {
  const { currentUser, logout, refreshUser } = useAuth();
  const myId = currentUser?.id;

  const store = useSocialStore();
  useInitialLoad(store, myId);
  useHideBlockedUsers(store, currentUser?.blockedUserIds);
  useRealtime(store, myId, { logout, refreshUser });

  return {
    toast: store.toast,
    showToast: store.showToast,
    dismissToast: () => store.setToast(null),
    ...postsPart(store),
    ...commentsPart(store),
    ...storiesPart(store, myId),
    ...friendsPart(store),
    ...chatPart(store),
    ...chatToolsPart(store, myId),
    ...communityPart(store),
    ...reelsPart(store),
    ...notificationsPart(store),
  };
}

const SocialContext = createContext<ReturnType<typeof useSocialState> | null>(null);

interface SocialProviderProps {
  children: React.ReactNode;
}

export const SocialProvider: React.FC<SocialProviderProps> = ({ children }) => (
  <SocialContext.Provider value={useSocialState()}>{children}</SocialContext.Provider>
);

// eslint-disable-next-line react-refresh/only-export-components -- hook dùng context đặt chung file với Provider cho dễ tìm
export function useSocial() {
  return useContext(SocialContext)!;
}

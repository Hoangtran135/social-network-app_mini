import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useSocial } from '../context/SocialContext';
import { useAuth } from '../context/AuthContext';
import { greetingFor, givenName } from '../utils/greeting';
import { CreatePostBox } from '../components/post/CreatePostBox';
import { ForYouFeed } from '../components/post/ForYouFeed';
import { StoryBar } from '../components/story/StoryBar';
import { CreateStoryModal } from '../components/story/CreateStoryModal';

// Trang bảng tin (/): lời chào theo buổi, thanh story, ô "Bạn đang nghĩ gì?" và MỘT bảng tin duy nhất
// (trộn bài của bạn bè, người theo dõi, của mình và bài theo sở thích — xem ForYouFeed).

export const FeedPage: React.FC = () => {
  const { stories } = useSocial();
  const { currentUser } = useAuth();
  const openCreatePost = useOutletContext<() => void>();
  const [isCreatingStory, setIsCreatingStory] = useState(false); // hộp thoại tạo tin (mở từ thanh story hoặc ô đăng bài)
  const openCreateStory = () => setIsCreatingStory(true);

  return (
    <div className="page-narrow">
      {currentUser && (
        <h1 className="mb-3 text-lg font-bold text-slate-800">
          {greetingFor()}, {givenName(currentUser.name)} 👋
        </h1>
      )}
      <StoryBar onCreate={openCreateStory} />
      {/* Chưa có tin nào thì thanh story ẩn đi, nút "Tạo tin" chuyển vào ô đăng bài */}
      <CreatePostBox onClick={openCreatePost} onCreateStory={stories.length === 0 ? openCreateStory : undefined} />
      {isCreatingStory && <CreateStoryModal onClose={() => setIsCreatingStory(false)} />}
      <ForYouFeed />
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Camera, FileText, Loader2, Search, X } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useFileUpload } from '../../../hooks/useFileUpload';
import { ChatMediaItem } from '../../../context/social/chatTools';
import { Conversation, Message } from '../../../types';
import { timeAgo } from '../../../utils/format';
import { toggleId } from '../../../utils/toggleId';
import { Avatar, DialogShell, TabButton } from '../../ui';
import { FriendPicker } from '../../common/FriendPicker';

// Các công cụ mở từ menu "..." của cửa sổ chat:
//   ChatSearchPanel     — tìm tin nhắn trong cuộc trò chuyện, bấm kết quả để nhảy tới tin đó
//   ChatMediaDialog     — kho ảnh, tệp, ghi âm đã gửi
//   GroupMembersDialog  — thành viên nhóm chat: thêm bạn bè, người tạo nhóm xoá được thành viên
//   GroupEditDialog     — đổi tên và ảnh nhóm chat

interface ChatSearchPanelProps {
  conversationId: string;
  onJump: (messageId: string) => void;
  onClose: () => void;
}

/** Ô tìm kiếm phủ lên danh sách tin nhắn. Gõ xong một nhịp thì tự tìm (không cần bấm Enter). */
export const ChatSearchPanel: React.FC<ChatSearchPanelProps> = ({ conversationId, onJump, onClose }) => {
  const { searchMessages } = useSocial();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Message[] | null>(null);

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      return;
    }
    let stale = false; // gõ tiếp trước khi kết quả cũ về thì bỏ kết quả cũ
    const timer = setTimeout(async () => {
      const found = await searchMessages(conversationId, text);
      if (!stale) setResults(found);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hàm lấy từ useSocial() được tạo mới mỗi lần render
  }, [query, conversationId]);

  return (
    <div className="absolute inset-0 z-20 bg-white flex flex-col">
      <div className="p-2 flex items-center gap-1.5 border-b border-slate-200">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm trong cuộc trò chuyện"
            aria-label="Tìm trong cuộc trò chuyện"
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-100 rounded-full focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <button aria-label="Đóng tìm kiếm" onClick={onClose} className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
        {results?.length === 0 && <p className="p-6 text-center text-xs text-slate-400">Không có tin nhắn nào khớp</p>}
        {results?.map((message) => (
          <button
            key={message.id}
            onClick={() => onJump(message.id)}
            className="w-full text-left px-3 py-2 flex items-start gap-2 hover:bg-slate-50 border-b border-slate-100"
          >
            <Avatar src={message.senderAvatar} size="w-7 h-7" />
            <span className="flex-1 min-w-0 text-xs">
              <span className="flex justify-between gap-2">
                <b className="truncate text-slate-800">{message.senderName}</b>
                <span className="text-[11px] text-slate-400 shrink-0">{timeAgo(message.createdAt)}</span>
              </span>
              <span className="block text-slate-600 break-words">{message.content}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

type MediaTab = 'image' | 'file' | 'audio';
const MEDIA_TABS: { value: MediaTab; label: string }[] = [
  { value: 'image', label: 'Ảnh' },
  { value: 'file', label: 'Video & tệp' },
  { value: 'audio', label: 'Ghi âm' },
];

interface ChatMediaDialogProps {
  conversationId: string;
  onClose: () => void;
}

/** Kho tệp của cuộc trò chuyện, chia 3 tab: ảnh (lưới), video & tệp (danh sách), ghi âm (nghe ngay). */
export const ChatMediaDialog: React.FC<ChatMediaDialogProps> = ({ conversationId, onClose }) => {
  const { loadChatMedia } = useSocial();
  const [media, setMedia] = useState<ChatMediaItem[] | null | undefined>(undefined); // undefined = đang tải, null = lỗi
  const [tab, setTab] = useState<MediaTab>('image');

  useEffect(() => {
    const load = async () => setMedia(await loadChatMedia(conversationId));
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hàm lấy từ useSocial() được tạo mới mỗi lần render
  }, [conversationId]);

  const items = (media || []).filter((item) => item.type === tab);

  return (
    <DialogShell label="File phương tiện và tệp" title="File phương tiện và tệp" onClose={onClose} scroll>
      <div className="flex gap-1.5 mb-3">
        {MEDIA_TABS.map((option) => (
          <TabButton key={option.value} active={tab === option.value} onClick={() => setTab(option.value)}>
            {option.label}
          </TabButton>
        ))}
      </div>
      <div className="overflow-y-auto min-h-32">
        {media === undefined && <Loader2 aria-label="Đang tải" className="mx-auto my-8 w-5 h-5 animate-spin text-slate-400" />}
        {media === null && <p className="py-8 text-center text-sm text-slate-500">Không tải được, vui lòng thử lại.</p>}
        {media && items.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Chưa có gì ở đây</p>}
        {tab === 'image' && items.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {items.map((item) => (
              <a key={`${item.messageId}-${item.url}`} href={item.url} target="_blank" rel="noreferrer" title={item.senderName}>
                <img src={item.url} alt={item.name} className="aspect-square w-full rounded-lg object-cover" />
              </a>
            ))}
          </div>
        )}
        {tab !== 'image' && (
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={`${item.messageId}-${item.url}`} className="p-2 rounded-xl bg-slate-50 text-xs">
                <p className="text-slate-500 mb-1">
                  {item.senderName} · {timeAgo(item.createdAt)}
                </p>
                {tab === 'audio' ? (
                  <audio controls preload="none" src={item.url} aria-label={item.name} className="w-full h-9" />
                ) : (
                  <a href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-semibold text-blue-600 hover:underline">
                    <FileText className="w-4 h-4 shrink-0" /> <span className="truncate">{item.name}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </DialogShell>
  );
};

interface GroupDialogProps {
  conversation: Conversation;
  meId: string;
  onClose: () => void;
}

/** Thành viên nhóm chat. Ai cũng thêm được bạn bè vào nhóm; chỉ người tạo nhóm xoá được người khác. */
export const GroupMembersDialog: React.FC<GroupDialogProps> = ({ conversation, meId, onClose }) => {
  const { friends, addChatMembers, removeChatMember } = useSocial();
  const confirm = useConfirm();
  const [adding, setAdding] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const memberIds = conversation.participants.map((member) => member.id);
  const addable = friends.filter((friend) => !memberIds.includes(friend.id));
  const isCreator = conversation.createdById === meId;
  const managedElsewhere = !!conversation.groupId; // chat chung của nhóm: thành viên đi theo nhóm

  const add = async () => {
    const users = addable.filter((friend) => selectedIds.includes(friend.id));
    if (await addChatMembers(conversation.id, users)) {
      setSelectedIds([]);
      setAdding(false);
    }
  };
  const remove = async (userId: string, name: string) => {
    if (await confirm(`Xoá ${name} khỏi nhóm chat?`)) removeChatMember(conversation.id, userId);
  };

  return (
    <DialogShell label="Thành viên nhóm chat" title={`Thành viên (${conversation.participants.length})`} onClose={onClose} scroll>
      <div className="overflow-y-auto space-y-3">
        {adding ? (
          <div className="space-y-2">
            {addable.length === 0 && <p className="text-xs text-slate-500">Bạn bè của bạn đều đã ở trong nhóm.</p>}
            <FriendPicker friends={addable} selectedIds={selectedIds} onToggle={(id) => setSelectedIds(toggleId(selectedIds, id))} />
            <div className="flex gap-2">
              <button onClick={() => setAdding(false)} className="btn-secondary flex-1">
                Huỷ
              </button>
              <button onClick={add} disabled={selectedIds.length === 0} className="btn-primary flex-1 disabled:opacity-50">
                Thêm {selectedIds.length > 0 && `(${selectedIds.length})`}
              </button>
            </div>
          </div>
        ) : (
          !managedElsewhere && (
            <button onClick={() => setAdding(true)} className="btn-secondary w-full">
              + Thêm người
            </button>
          )
        )}
        <ul className="space-y-2">
          {conversation.participants.map((member) => (
            <li key={member.id} className="flex items-center gap-3">
              <Avatar src={member.avatar} size="size-9" />
              <div className="flex-1 min-w-0 text-sm">
                <p className="font-semibold text-slate-800 truncate">
                  {member.name}
                  {member.id === meId && ' (Bạn)'}
                </p>
                {member.id === conversation.createdById && <p className="text-[11px] text-slate-500">Người tạo nhóm</p>}
              </div>
              {isCreator && member.id !== meId && !managedElsewhere && (
                <button onClick={() => remove(member.id, member.name)} className="text-xs font-semibold text-rose-600 hover:underline">
                  Xoá
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </DialogShell>
  );
};

/** Đổi tên và ảnh nhóm chat (thành viên nào cũng đổi được, như Messenger). */
export const GroupEditDialog: React.FC<Omit<GroupDialogProps, 'meId'>> = ({ conversation, onClose }) => {
  const { updateGroupChat } = useSocial();
  const [name, setName] = useState(conversation.name || '');
  const [avatar, setAvatar] = useState(conversation.avatar || '');
  const upload = useFileUpload((files) => setAvatar(files[0].url));
  const nameChanged = !!name.trim() && name.trim() !== conversation.name;
  const avatarChanged = !!avatar && avatar !== conversation.avatar;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const changes = { name: nameChanged ? name.trim() : undefined, avatar: avatarChanged ? avatar : undefined };
    if (await updateGroupChat(conversation.id, changes)) onClose();
  };

  return (
    <DialogShell label="Tuỳ chỉnh nhóm chat" title="Tuỳ chỉnh nhóm chat" size="sm" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="flex justify-center">
          <button type="button" onClick={upload.open} aria-label="Đổi ảnh nhóm" className="relative">
            <Avatar src={avatar} size="size-20" />
            <span className="absolute bottom-0 right-0 p-1.5 rounded-full bg-slate-800 text-white">
              {upload.isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
            </span>
          </button>
          <input ref={upload.inputRef} type="file" accept="image/*" className="hidden" onChange={upload.onChange} />
        </div>
        <label className="block text-xs font-semibold text-slate-600">
          Tên nhóm
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} className="input mt-1" />
        </label>
        <button type="submit" disabled={!nameChanged && !avatarChanged} className="btn-primary w-full disabled:opacity-50">
          Lưu
        </button>
      </form>
    </DialogShell>
  );
};

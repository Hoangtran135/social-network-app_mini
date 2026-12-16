# Cấu trúc Frontend (thư mục `src/`)

React 19 + TypeScript + Tailwind CSS 4 + React Router 7. Dữ liệu lấy từ API (`/api/...`), cập nhật tức thì qua Socket.io.

## Sơ đồ thư mục

```
src/
├── main.tsx, App.tsx      Điểm khởi động: khai báo các route (đường dẫn → trang) và bọc các Provider
├── types.ts               Kiểu dữ liệu dùng chung (User, Post, Comment, Message...)
├── pages/                 Mỗi file là MỘT trang ứng với một đường dẫn (FeedPage = "/", ProfilePage = "/profile/:id"...)
│   └── admin/             Các trang quản trị hệ thống (/admin/...)
├── layout/                Khung chung: Navbar, sidebar trái / phải, thanh điều hướng dưới (điện thoại), ô tìm kiếm
├── components/            Các mảnh giao diện dùng lại, chia theo chức năng:
│   ├── post/              thẻ bài viết, hộp đăng bài, bình luận, thăm dò...
│   ├── chat/              cửa sổ chat, danh sách tin nhắn
│   ├── story/, reel/      story 24 giờ, video ngắn
│   ├── group/, page/      nhóm, trang (fanpage)
│   ├── search/, admin/    kết quả tìm kiếm, bảng quản trị
│   └── ui.tsx ...         nút, avatar, hộp thoại... dùng ở khắp nơi
├── context/               "Kho dữ liệu" dùng chung cho cả ứng dụng (xem bên dưới)
├── hooks/                 Hook tự viết: useClickOutside, useEscapeKey, useFileUpload, useMention...
└── utils/                 Hàm thuần (không có giao diện): định dạng thời gian, gọi API, xếp hạng bình luận, lưu localStorage...
```

**Quy tắc chia file:**
- **Trang** chỉ ghép các component lại và lấy dữ liệu.
- **Component** chỉ lo hiển thị và nhận thao tác của người dùng.
- **Logic tính toán** (xếp hạng, định dạng, kiểm tra) nằm trong `utils/` để test riêng được.

## Các "kho dữ liệu" (`context/`)

| Context | Giữ gì | Dùng thế nào |
|---|---|---|
| `AuthContext` | người đang đăng nhập, đăng nhập / đăng xuất, sửa hồ sơ; mở app mà server lỗi tạm thời thì `connectionFailed` = true (App.tsx hiện màn hình "Thử lại", không đăng xuất) | `const { currentUser } = useAuth()` |
| `SocialContext` | bài viết, bình luận, story, bạn bè, tin nhắn, thông báo, toast | `const { posts, createPost } = useSocial()` |
| `ChatWindowsContext` | các cửa sổ chat đang mở ở góc màn hình | `useChatWindows()` |
| `ConfirmDialogContext` | hộp thoại "Bạn có chắc...?" | `const confirm = useConfirm()` |
| `ThemeContext` | giao diện sáng / tối | `useTheme()` |

`SocialContext` là phần lớn nhất nên được chia nhỏ trong `context/social/`:

| File | Nội dung |
|---|---|
| `store.ts` | toàn bộ state (`useState`) + hàm tiện ích dùng chung: `showToast`, `attempt` (bắt lỗi → hiện toast đỏ), `updatePosts`... |
| `effects.ts` | khi đăng nhập thì tải dữ liệu ban đầu; khi chặn ai đó thì ẩn ngay nội dung của họ |
| `realtime.ts` | nhận sự kiện Socket.io: tin nhắn mới, thông báo, bài viết được sửa, người online... |
| `posts.ts` | bảng tin, "Dành cho bạn", đăng / sửa / xoá / cảm xúc / lưu / ghim / chia sẻ / ẩn bài |
| `comments.ts` | bình luận: tải, thêm, sửa, xoá, cảm xúc |
| `stories.ts` | story: đăng, xem, cảm xúc, xoá |
| `friends.ts` | bạn bè, lời mời kết bạn, theo dõi |
| `chat.ts` | hội thoại, tin nhắn, đang gõ, biệt danh, màu chủ đề |
| `community.ts` | bài của nhóm và trang, quyền quản trị viên |
| `reels.ts` | video ngắn |
| `notifications.ts` | thông báo |

Mọi hàm thao tác đều theo cùng một khuôn:

```ts
createPost: (data) =>
  attempt(async () => {                                   // lỗi → toast đỏ, không làm sập trang
    const { post } = await api.post('/posts', data);      // 1. gọi API
    setPosts((list) => [post, ...list]);                  // 2. cập nhật state → giao diện tự vẽ lại
    showToast('Đã đăng bài viết thành công!');            // 3. báo cho người dùng
  }, 'Không thể đăng bài viết.'),
```

## Luồng dữ liệu của một thao tác (ví dụ: thả cảm xúc)

1. Người dùng bấm nút "Thích" trong `components/post/PostCard.tsx`.
2. Component gọi `toggleReaction(postId, 'like')` lấy từ `useSocial()`.
3. Hàm trong `context/social/posts.ts` gọi `POST /api/posts/:id/react`.
4. Server lưu vào MongoDB, trả bài viết mới, rồi gửi `post:update` qua Socket.io cho những người đang xem bài.
5. Máy mình thay bài viết trong state. Máy người khác nhận `post:update` trong `realtime.ts` và cũng cập nhật. Số cảm xúc đổi ngay trên mọi màn hình.

## Nút nào hiện cho ai (khớp với quyền ở server)

Nguyên tắc: **ai được làm thì thấy nút, ai không được thì không thấy**. Giao diện tính quyền theo đúng quy tắc của server, ví dụ:

| Nút | Giao diện tính ở | Server kiểm tra ở |
|---|---|---|
| Ghim / Xoá bình luận của người khác | `PostCard` → `canManage` (tác giả, chủ tường, quản trị viên nhóm / trang) → `CommentSection` | `server/postManagers.ts` (`canManagePost`) |
| Xoá bài người khác đăng lên tường mình | `PostCard` → `isWallOwner` | `DELETE /api/posts/:id` (tác giả hoặc chủ tường) |
| Xoá / ghim bài trong nhóm | `PostCard` → `canModerate` (vai trò trong nhóm) | `server/routes/groups/posts.ts` |
| Quản trị trang | `page.myRole` | `requirePageAdmin` / `requirePageOwner` trong `pages.routes.ts` |

Dù giao diện có ẩn nút, server **vẫn luôn kiểm tra lại** (gọi API trực tiếp cũng bị từ chối với mã 403).

## Dữ liệu lưu trên trình duyệt (`localStorage`)

Toàn bộ việc đọc / ghi đi qua `utils/localStore.ts`, nên nếu trình duyệt chặn localStorage thì ứng dụng vẫn chạy bình thường.

| Dữ liệu | File |
|---|---|
| Token đăng nhập | `utils/api.ts` |
| Giao diện sáng / tối | `context/ThemeContext.tsx` |
| Lịch sử tìm kiếm gần đây (mỗi tài khoản một danh sách, tối đa 8) | `utils/recentSearches.ts` |
| Bản nháp bài viết đang gõ dở | `utils/postDraft.ts` |

## Test

- `tests/client/` dựng toàn bộ ứng dụng với một server giả (`fakeServer.ts`), rồi bấm và gõ như người dùng thật (Testing Library).
- `tests/server/` gọi API thật trên một cơ sở dữ liệu MongoDB tạm.

Chạy:
- `npm run test:coverage`: chạy hết test và đo độ phủ;
- `npm run typecheck` và `npm run lint`: kiểm tra kiểu và quy tắc viết code.

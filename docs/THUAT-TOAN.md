# Các thuật toán xếp hạng trong SocialNet

Mục tiêu chung: **người xem thấy trước những gì liên quan tới mình**. Thứ tự không ngẫu nhiên và không chỉ theo thời gian. Mọi thuật toán đều là phép **cộng điểm có trọng số**, chạy ngay trong server và không dùng AI bên ngoài. Mỗi thuật toán đều có test tự động.

| Nơi hiển thị | Xếp theo | File chính |
|---|---|---|
| Bảng tin "Dành cho bạn" | sở thích + quan hệ + **độ thân thiết** + độ mới + tương tác + thịnh hành | `server/recommend.ts` (`rankPosts`) |
| Story | của mình → chưa xem → **thân thiết** → mới | `server/routes/stories.routes.ts` (`sortStories`) |
| Danh sách bạn bè / liên hệ | **thân thiết**; ở thanh bên phải: người online lên trước | `server/routes/friends.routes.ts`, `src/layout/RightSidebar.tsx` |
| Reels | quan hệ + **thân thiết** + **sở thích** + độ mới + tương tác | `server/routes/reels.routes.ts` (`reelScore`) |
| Bình luận | "Phù hợp nhất": của mình, chủ bài, bạn bè, nhiều tương tác | `src/utils/commentRanking.ts` |
| Gợi ý kết bạn | bạn chung, chung nhóm / trang, chung sở thích, cùng nơi sống | `server/recommend.ts` (`rankFriendSuggestions`) |
| Gợi ý nhóm / trang | hợp sở thích + số bạn bè đã tham gia + độ phổ biến | `server/recommend.ts` |
| Tìm kiếm | quan hệ xã hội trước, rồi độ khớp từ khoá, độ phổ biến, độ mới | `server/routes/search.routes.ts` |
| Xu hướng | chủ đề / hashtag được nhắc nhiều nhất trong 48 giờ | `server/routes/trending.routes.ts` |

---

## 1. Độ thân thiết (`server/closeness.ts`)

Đây là con số cho biết **mình hay tương tác với ai** trong 30 ngày gần đây. Mỗi hành động cộng điểm cho người kia:

| Hành động | Điểm |
|---|---|
| Mình thả cảm xúc một bài của họ | +1 |
| Mình bình luận vào bài của họ | +2 |
| Họ thả cảm xúc bài của mình | +0,5 |
| Họ bình luận vào bài của mình | +1 |
| Mỗi tin nhắn mình gửi trong chat riêng với họ | +0,2 (tối đa 4) |

- Hành động **của mình** được tính nặng hơn hành động **của họ**, vì việc mình chủ động tương tác cho thấy mình quan tâm tới họ.
- Bình luận được tính nặng hơn cảm xúc, vì viết bình luận tốn công hơn bấm một nút.
- Điểm từ tin nhắn có trần 4, để một cuộc trò chuyện dài không lấn át mọi thứ khác.
- Từ **10 điểm** trở lên được coi là "bạn thân". Hàm `closenessLevel` quy điểm về khoảng 0..1 để các thuật toán khác cộng vào.

## 2. Bảng tin "Dành cho bạn" (`rankPosts`)

**Bước 1: hồ sơ sở thích.** Mỗi chủ đề có một điểm, được cộng từ các nguồn sau:
- chủ đề người dùng tự chọn: +3;
- bài đã thả cảm xúc: +1; đã bình luận: +2; tự đăng: +1,5;
- cử chỉ: xem bài +0,3, dừng lại đọc đến +1,2, lưu +2, chia sẻ +3;
- tín hiệu âm: ẩn bài −2, "không quan tâm" −3.

Điểm cũ giảm dần theo thời gian: cứ sau 14 ngày thì giảm còn một nửa.

**Bước 2: chấm điểm từng bài.**

```
điểm = 3 × hợp sở thích
     + 1,5 × quan hệ        (bạn bè = 1, đang theo dõi = 0,7)
     + 1,5 × thân thiết     (0..1, từ closeness.ts)
     + 2 × độ mới           (giảm dần theo giờ)
     + tương tác + thịnh hành
     − bài đã xem trong 2 ngày − chủ đề bị né − dấu hiệu spam
```

**Bước 3: đa dạng hoá.**
- Trong vài bài liên tiếp, bài cùng tác giả hoặc cùng chủ đề bị trừ điểm.
- Cứ 7 bài thì chèn 1 bài **khám phá** có chủ đề mới, để người dùng không bị "nhốt" trong vài chủ đề quen.

**Người mới** chưa có sở thích sẽ được ưu tiên bài đang thịnh hành. Mỗi bài đều kèm lý do ("Vì sao tôi thấy bài này?"), ví dụ *"Bạn hay tương tác với người đăng"*.

## 3. Story (`sortStories`)

Story được gom theo người đăng, nên story của cùng một người luôn đứng liền nhau. Thứ tự ưu tiên:

1. Story của chính mình.
2. Người còn story mình **chưa xem**.
3. Người **thân thiết** hơn.
4. Người đăng gần đây hơn.

Nếu mọi tiêu chí đều bằng nhau, xếp theo id để thứ tự cố định, không nhảy mỗi lần tải lại.

## 4. Danh sách bạn bè / liên hệ

- API `/api/friends` trả bạn bè theo độ thân thiết giảm dần.
- Thanh liên hệ bên phải đưa người đang online lên trước. Phép sắp xếp của JavaScript giữ nguyên thứ tự cũ khi hai phần tử bằng nhau, nên **trong** nhóm online (và nhóm offline) người thân hơn vẫn đứng trước.

## 5. Reels (`reelScore`)

```
điểm = quan hệ      (bạn bè 50, theo dõi 35, của mình 10)
     + 15 × thân thiết
     + 20 × hợp sở thích
     + độ mới        (tối đa 30, giảm dần trong khoảng 30 ngày)
     + 2 × cảm xúc + 3 × bình luận + log(lượt xem)
```

## 6. Bình luận "Phù hợp nhất" (`commentRelevance`)

| Bình luận | Điểm |
|---|---|
| Của chính mình | +5 |
| Của chủ bài viết | +3 |
| Của bạn bè | +2 |
| Mỗi cảm xúc | +1 |
| Mỗi câu trả lời | +2 |

- Bằng điểm thì bình luận cũ đứng trước, để giữ mạch hội thoại.
- Bình luận được chủ bài **ghim** luôn đứng đầu, bất kể cách sắp xếp.
- Người xem vẫn chọn được Cũ nhất / Mới nhất / Nổi bật.

---

## Câu hỏi thường gặp khi bảo vệ

**Vì sao không dùng AI?**
Cộng điểm có trọng số thì giải thích được từng con số, chạy nhanh, không tốn phí và test được chính xác. Với quy mô dự án này, cách đó là đủ.

**Trọng số lấy ở đâu ra?**
Trọng số được chọn theo nguyên tắc "hành động càng tốn công thì càng thể hiện sự quan tâm" (bình luận > cảm xúc > xem). Tất cả nằm trong các hằng số ở đầu file (`W`, `CLOSENESS_POINTS`, `RELEVANCE_POINTS`), nên muốn chỉnh chỉ cần sửa một chỗ.

**Có chậm không?**
- Bảng tin chỉ chấm điểm 300 bài mới nhất mà người xem được phép thấy (không cắt theo ngày, để cộng đồng ít bài mới vẫn có bài gợi ý).
- Độ thân thiết chỉ xét tương tác 30 ngày gần đây; mỗi truy vấn đều có giới hạn số bản ghi (ví dụ tối đa 500).
- Các truy vấn độc lập chạy song song (`Promise.all`).
- Các trường hay lọc đã có chỉ mục (index) trong MongoDB.

**Làm sao biết thuật toán đúng?**
Mỗi quy tắc đều có test riêng:
- `tests/server/closeness.test.ts`: độ thân thiết, story, bạn bè, bảng tin, reels;
- `tests/server/recommend.test.ts`: bảng tin "Dành cho bạn" và các gợi ý;
- `tests/client/comment-features.test.tsx`: thứ tự bình luận.

Trong test, bài "được kỳ vọng đứng trên" được cố ý đăng **trước** (cũ hơn). Như vậy test chỉ qua khi thuật toán thật sự có tác dụng, không phải nhờ bài mới hơn.

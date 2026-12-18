// Nội dung bài viết của dữ liệu demo, xếp theo tên đăng nhập (username) của từng người.
// Mỗi người có 2 nhóm bài:
//   - recent:   bài thường, sẽ được rải từ vài phút đến vài tháng trước
//   - memories: bài "Kỷ niệm", đặt đúng ngày + tháng hôm nay của 1, 2, 3... năm trước

/** Một bài viết mẫu. `images` là SỐ ảnh minh hoạ sẽ gắn vào bài (không phải đường dẫn). */
export type PostSeed = { content: string; images?: number; feeling?: string; location?: string; privacy?: 'public' | 'friends' };

export const POSTS_BY_USER: Record<string, { recent: PostSeed[]; memories: PostSeed[] }> = {
  xuanhoang: {
    recent: [
      { content: 'Chào mừng mọi người đến với Social Network App! Đây là bản demo phục vụ báo cáo tốt nghiệp 🎓', images: 1 },
      { content: 'Còn 2 tuần nữa là bảo vệ, chạy nước rút thôi 💪', feeling: 'đang code 💻' },
      { content: 'Cuối cùng cũng xong phần realtime bằng Socket.io, tin nhắn hiện ngay lập tức 🚀' },
      { content: 'Cà phê sáng cùng team trước buổi họp nhóm ☕', images: 2, location: 'Hà Nội' },
      { content: 'Ai có kinh nghiệm deploy Node.js lên VPS Windows cho mình hỏi chút với 🙏', privacy: 'friends' },
    ],
    memories: [
      { content: 'Ngày đầu tiên nhập học Bách Khoa, trường to quá 😳', images: 1, location: 'Hà Nội' },
      { content: 'Lần đầu viết được chương trình "Hello World" bằng C, vui như Tết 😂' },
      { content: 'Đi Sa Pa cùng lớp, lạnh nhưng vui cực ❄️', images: 2, location: 'Sa Pa' },
    ],
  },
  quocbao: {
    recent: [
      { content: 'Vừa hoàn thành xong dự án mới, cảm giác thật tuyệt vời! 🚀', images: 1 },
      { content: 'Cuối tuần này đi cà phê không mọi người?' },
      { content: 'Bà Nà hôm nay đông quá, nhưng cảnh vẫn đẹp 😍', images: 2, location: 'Đà Nẵng' },
      { content: 'Review nhanh chiếc laptop mới: pin trâu, màn đẹp, gõ phím êm 👍', feeling: 'hào hứng 🌟' },
    ],
    memories: [
      { content: 'Ngày đầu đi làm ở FPT, hồi hộp ghê 😅', location: 'Đà Nẵng' },
      { content: 'Chuyến đi Hội An đáng nhớ nhất năm 🏮', images: 2, location: 'Hội An' },
    ],
  },
  camle: {
    recent: [
      { content: 'Bình minh trên vịnh Hạ Long đẹp không thể tả 🌅', images: 2, location: 'Hạ Long' },
      { content: 'Bộ ảnh chụp tại Đà Lạt tuần trước, mọi người thấy sao? 📷', images: 3, location: 'Đà Lạt' },
      { content: 'Mẹo nhỏ: chụp ngược sáng lúc 5h chiều sẽ có màu rất ấm 🌇' },
      { content: 'Studio mới sơn lại tường, chào đón các bạn ghé chụp nhé!', images: 1 },
    ],
    memories: [
      { content: 'Chiếc máy ảnh film đầu tiên của mình 📸', images: 1 },
      { content: 'Buổi triển lãm ảnh đầu tiên, cảm ơn mọi người đã đến ❤️', images: 2, location: 'TP. Hồ Chí Minh' },
      { content: 'Chụp ảnh cưới cho bạn thân, xúc động quá 🥹', images: 1 },
    ],
  },
  ducduy: {
    recent: [
      { content: 'Ai có tài liệu học React hay không cho mình xin với ạ 😅' },
      { content: 'Hôm nay bảo vệ đồ án, hồi hộp quá 😰', feeling: 'hào hứng 🌟' },
      { content: 'Vừa hiểu ra useEffect chạy khi nào, ngộ ra nhiều điều 😂' },
      { content: 'Ngày đầu thực tập ở VNG, văn phòng xịn thật sự', images: 1, location: 'Hà Nội' },
    ],
    memories: [
      { content: 'Thi xong đại học rồi, giờ chỉ chờ kết quả thôi 🙏' },
      { content: 'Nhận được học bổng kỳ này, cảm ơn bố mẹ đã luôn ủng hộ ❤️', images: 1 },
    ],
  },
  thuha: {
    recent: [
      { content: 'Cuốn sách tuần này: "Nhà giả kim". Rất đáng đọc!', images: 1 },
      { content: 'Trời Sài Gòn chiều nay mưa, ngồi quán quen đọc sách ☔', feeling: 'thư giãn ☕' },
      { content: 'Góc đọc sách mới decor xong, xinh chưa 📚', images: 2 },
      { content: 'Mọi người gợi ý giúp mình vài cuốn tiểu thuyết trinh thám nhé!', privacy: 'friends' },
    ],
    memories: [
      { content: 'Ngày đầu đứng lớp, học trò dễ thương quá 🥰', location: 'TP. Hồ Chí Minh' },
      { content: 'Hà Nội mùa thu, lá vàng rơi đầy phố 🍂', images: 1, location: 'Hà Nội' },
    ],
  },
  anhkhoa: {
    recent: [
      { content: 'Tối nay live stream game mới lúc 20h, mọi người vào ủng hộ nha!', images: 1 },
      { content: 'Vừa unbox bàn phím cơ mới, gõ sướng tay ghê 😍', images: 1 },
      { content: 'Kênh vừa đạt 10.000 người theo dõi, cảm ơn mọi người rất nhiều! 🎉', feeling: 'hạnh phúc 😊' },
      { content: 'Setup góc máy mới, đèn RGB hơi chói 😂', images: 2 },
    ],
    memories: [
      { content: 'Buổi stream đầu tiên, có đúng 3 người xem 🤣' },
      { content: 'Thắng giải game sinh viên toàn thành phố 🏆', images: 1, location: 'Cần Thơ' },
    ],
  },
  ngoclinh: {
    recent: [
      { content: 'Quán bún chả này ngon xuất sắc, phải thử ngay! 🍜', images: 1, location: 'Đà Nẵng' },
      { content: 'Công thức nấu phở bò chuẩn vị Hà Nội, ai cần thì để lại comment nhé' },
      { content: 'Mì Quảng ếch ở đây là chân ái 🐸', images: 2, feeling: 'đang ăn 🍕' },
      { content: 'Tuần sau review 5 quán bánh xèo, mọi người muốn quán nào?' },
    ],
    memories: [
      { content: 'Lần đầu tự làm bánh flan, hơi rỗ nhưng ngon 😋', images: 1 },
      { content: 'Food tour Huế 3 ngày 2 đêm, no căng bụng 🍲', images: 2, location: 'Huế' },
    ],
  },
  giaphuc: {
    recent: [
      { content: 'Deploy thành công lên production sau một đêm thức trắng debug 😴' },
      { content: 'Học thêm được một pattern hay trong lúc code hôm nay: Repository Pattern' },
      { content: 'Hoàn thành half marathon 21km đầu tiên 🏃', images: 1, feeling: 'tuyệt vời 🌄' },
      { content: 'Chạy bộ 6h sáng quanh Hồ Tây, không khí trong lành quá', images: 1, location: 'Hà Nội' },
    ],
    memories: [
      { content: 'Nhận offer đầu tiên ở Viettel 🎉' },
      { content: 'Tốt nghiệp rồi! Cảm ơn thầy cô và bạn bè 🎓', images: 2, location: 'Hà Nội' },
    ],
  },
  thanhtung: {
    recent: [
      { content: 'Cover lại bài "Nơi này có anh" bằng guitar, mọi người nghe thử nha 🎸' },
      { content: 'Lớp guitar cuối tuần còn 3 suất, ai muốn học inbox mình nhé' },
      { content: 'Sáng nay cà phê vợt, nghe nhạc Trịnh, bình yên lắm', feeling: 'thư giãn ☕', images: 1 },
    ],
    memories: [
      { content: 'Đêm diễn đầu tiên ở phòng trà, run tay luôn 😅', images: 1, location: 'TP. Hồ Chí Minh' },
      { content: 'Mua được cây đàn mơ ước sau 1 năm tiết kiệm 🎶', images: 1 },
    ],
  },
  maianh: {
    recent: [
      { content: 'Vừa ra mắt bộ icon mới cho dự án, feedback giúp mình nhé 🎨', images: 2 },
      { content: 'Màu năm nay đúng là pastel lên ngôi 💜' },
      { content: 'Workshop thiết kế UI cuối tuần, vui và học được nhiều', images: 1, location: 'Hà Nội' },
    ],
    memories: [
      { content: 'Bản vẽ đầu tiên được đăng lên tạp chí 🥳', images: 1 },
      { content: 'Trượt phỏng vấn lần 3, nhưng không bỏ cuộc 💪' },
    ],
  },
  hainam: {
    recent: [
      { content: 'Cung đường Hà Giang mùa hoa tam giác mạch 🌸', images: 3, location: 'Hà Giang' },
      { content: 'Đoàn khách tuần này siêu dễ thương, cảm ơn mọi người ❤️', images: 1 },
      { content: 'Kinh nghiệm phượt Tây Bắc mùa mưa: nhớ mang áo mưa bộ và đồ sửa xe 🏍️' },
    ],
    memories: [
      { content: 'Check-in cột cờ Lũng Cú lần đầu tiên 🇻🇳', images: 1, location: 'Hà Giang' },
      { content: 'Xe hỏng giữa đèo Mã Pí Lèng, may có người dân giúp 🙏', location: 'Hà Giang' },
      { content: 'Ngắm hoàng hôn ở Mũi Né, đẹp như tranh 🌅', images: 1, location: 'Phan Thiết' },
    ],
  },
  baongoc: {
    recent: [
      { content: 'Sau ca trực đêm, tự thưởng một chiếc bánh tiramisu tự làm 🍰', images: 1 },
      { content: 'Nhắc mọi người uống đủ nước và ngủ đủ giấc nhé 🩺', privacy: 'public' },
      { content: 'Công thức bánh bông lan trứng muối, ai cần mình gửi nè', images: 2, feeling: 'yêu đời ❤️' },
    ],
    memories: [
      { content: 'Ngày đầu mặc áo blouse trắng 👩‍⚕️', images: 1, location: 'Hà Nội' },
      { content: 'Thi xong nội trú rồi, giờ thì ngủ bù thôi 😴' },
    ],
  },
};

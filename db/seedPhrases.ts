// Kho câu chữ để GHÉP nội dung dữ liệu mẫu cho đa dạng (tránh hàng nghìn bài giống hệt nhau):
// mỗi bài = câu mở đầu (có thể bỏ) + câu chính theo chủ đề + một câu kể thêm + câu kết + hashtag.
// Số cách ghép rất lớn nên gần như không có hai bài trùng nhau.
import { chance, pick, randInt, sample } from './seedRandom';

/** Câu mở đầu chung, đứng trước câu chính (chuỗi rỗng = không mở đầu). */
export const OPENERS = [
  '',
  '',
  '',
  'Lâu rồi mới lên đây viết vài dòng.',
  'Ghi lại để sau này đọc lại.',
  'Chuyện nhỏ thôi nhưng muốn kể với mọi người.',
  'Cập nhật nhanh một chút nè.',
  'Cuối tuần vừa rồi khá đáng nhớ.',
  'Tuần này bận mà vẫn tranh thủ được một chút.',
  'Mới sáng ra đã thấy vui.',
  'Ai đọc được bài này thì chúc một ngày tốt lành nhé.',
  'Không biết có ai giống mình không.',
  'Hôm qua có một chuyện hay muốn chia sẻ.',
];

/** Câu kết chung, đứng sau phần kể (chuỗi rỗng = không có câu kết). */
export const CLOSERS = [
  '',
  '',
  'Mọi người thấy sao?',
  'Ai có kinh nghiệm thì chia sẻ thêm giúp mình nhé!',
  'Lưu lại để lần sau còn nhớ.',
  'Có ai muốn đi / thử cùng không?',
  'Bình luận cho mình biết ý kiến của bạn nha.',
  'Hẹn gặp mọi người ở bài sau.',
  'Chúc mọi người một tuần thật nhiều năng lượng!',
  'Mình sẽ cập nhật thêm khi có tin mới.',
  'Cảm ơn mọi người đã đọc tới đây ❤️',
  'Biết đâu lại giúp được ai đó.',
];

/** Câu kể thêm cho từng chủ đề (nhắc lại từ khoá của chủ đề để bộ gán chủ đề vẫn nhận ra). */
export const TOPIC_EXTRAS: Record<string, string[]> = {
  'du lịch': [
    'Chi phí cả chuyến chưa tới 3 triệu nếu đi theo nhóm 4 người.',
    'Homestay nhỏ nhưng sạch, chủ nhà còn mời trà buổi tối.',
    'Lịch trình mình để ở bình luận cho ai cần tham khảo.',
    'Đường đi hơi xa nhưng phong cảnh hai bên làm quên hết mệt.',
    'Lần sau chắc chắn sẽ quay lại vào mùa lúa chín.',
    'Nhớ mang áo khoác vì buổi tối trên núi lạnh hơn mình nghĩ.',
    'Chuyến đi này đi cùng hội bạn thân chơi với nhau hơn 10 năm.',
    'Đặt vé sớm 2 tháng nên được giá khá tốt.',
  ],
  'ẩm thực': [
    'Món ăn ở đây giá chỉ khoảng 40 nghìn mà no căng bụng.',
    'Bí quyết của công thức nằm ở nước dùng ninh xương suốt 8 tiếng.',
    'Quán mở từ 6 giờ sáng, đến trễ là hết món ngon.',
    'Bữa tối hôm đó ai cũng ăn sạch không chừa một miếng.',
    'Lần đầu tự nấu ăn món này mà thành công ngoài mong đợi.',
    'Ăn kèm chén nước mắm chua ngọt là chuẩn vị, ngon khó cưỡng.',
    'Mình đã thử 5 quán quanh đây và đây là quán ngon nhất.',
    'Công thức mình ghi lại chi tiết, ai cần cứ nhắn nhé.',
  ],
  'công nghệ': [
    'Tổng chi phí nâng cấp khoảng 2 triệu, dùng mượt hơn hẳn.',
    'Pin trụ được trọn một ngày làm việc mà không cần sạc.',
    'Mình dùng thêm phần mềm ghi chú để quản lý công việc.',
    'Ai đang phân vân thì cứ hỏi, mình trả lời hết sức có thể.',
    'Cài đặt mất khoảng 15 phút, không khó như mình tưởng.',
    'Sau một tháng dùng thử, mình vẫn hài lòng với lựa chọn này.',
    'Điểm trừ duy nhất là giá hơi cao so với mặt bằng chung.',
    'Mình đã viết lại vài đoạn code cho gọn và dễ bảo trì hơn.',
  ],
  'âm nhạc': [
    'Bài này mình nghe đi nghe lại cả tuần không chán.',
    'Ban nhạc chơi live còn hay hơn bản thu âm.',
    'Tập mỗi ngày 30 phút, sau một tháng đã thấy tiến bộ.',
    'Ai cùng gu nhạc thì kết bạn nói chuyện nhé.',
    'Hợp âm không khó, người mới tập đàn cũng chơi được.',
    'Âm thanh ấm, nghe bằng tai nghe tốt thì càng tuyệt.',
    'Mình đã thêm bài này vào playlist yêu thích.',
    'Lần đầu đứng hát trước đám đông, run nhưng vui.',
  ],
  'thể thao': [
    'Quan trọng nhất vẫn là khởi động kỹ để tránh chấn thương.',
    'Mình tập 4 buổi một tuần, mỗi buổi khoảng 45 phút.',
    'Cân nặng giảm 3kg sau hai tháng tập luyện đều đặn.',
    'Có hội bạn tập cùng nên chẳng ngày nào muốn bỏ.',
    'Đôi giày mới êm chân, chạy đường dài không bị đau.',
    'Uống đủ nước và ngủ sớm giúp hồi phục nhanh hơn hẳn.',
    'Mục tiêu tháng sau là hoàn thành giải chạy 21km.',
    'Ai mới bắt đầu thì cứ tập nhẹ, đừng nóng vội.',
  ],
  'sách': [
    'Cuốn sách chỉ hơn 200 trang nhưng đọng lại rất nhiều.',
    'Mình đọc mỗi tối 20 trang trước khi ngủ.',
    'Đoạn mình thích nhất nằm ở chương cuối.',
    'Tác giả viết giản dị mà sâu sắc, đọc rất cuốn.',
    'Ai muốn mượn sách thì nhắn mình nhé.',
    'Mục tiêu năm nay là đọc đủ 24 cuốn.',
    'Mình đã ghi chú lại vài trích dẫn hay vào sổ tay.',
    'Đọc xong cuốn này mình muốn tìm thêm sách cùng tác giả.',
  ],
  'phim ảnh': [
    'Kết phim bất ngờ, cả rạp ồ lên một tiếng.',
    'Diễn viên chính diễn quá tròn vai, xứng đáng giải thưởng.',
    'Phim có nhiều cảnh quay đẹp đến mức muốn xem lại ngay.',
    'Không spoil đâu, mọi người đi xem phim đi nhé.',
    'Phim dài gần 3 tiếng mà không thấy chán chút nào.',
    'Series này cày một mạch hết cả cuối tuần.',
    'Phần hình ảnh và kỹ xảo của phim làm rất có tâm.',
    'Ai đã xem phim rồi thì vào bàn luận với mình nhé.',
  ],
  'nhiếp ảnh': [
    'Ảnh chụp bằng ống kính 50mm, khẩu độ f/1.8.',
    'Giờ vàng chỉ kéo dài khoảng 20 phút, phải canh thật nhanh.',
    'Mình chỉnh màu nhẹ bằng một preset tự làm.',
    'Chụp hơn 300 tấm mới chọn được vài tấm ưng ý.',
    'Ánh sáng tự nhiên vẫn là đẹp nhất.',
    'Ai cần preset thì để lại bình luận nhé.',
    'Máy ảnh cũ nhưng màu vẫn rất có hồn.',
    'Bố cục đơn giản mà nhìn lại thấy thích.',
  ],
  'học tập': [
    'Học tập mỗi ngày 2 tiếng, chia nhỏ thành từng phần 25 phút.',
    'Nhóm học online giúp mình ôn thi có động lực hơn nhiều.',
    'Tài liệu môn học mình tổng hợp lại, ai cần thì xin nhé.',
    'Điểm số không phải tất cả nhưng cố gắng học tập thì đáng tự hào.',
    'Mình dùng sơ đồ tư duy để ôn thi nhanh trước giờ kiểm tra.',
    'Học tiếng Anh mỗi ngày một chút, quan trọng là đều đặn.',
    'Thầy cô và bạn bè giúp đỡ mình rất nhiều trong học tập kỳ này.',
    'Đợt thi cuối kỳ tới mình đặt mục tiêu cao hơn một chút.',
  ],
  'thú cưng': [
    'Boss nhà mình ăn khoẻ, ngủ nhiều, quậy cũng nhiều.',
    'Mới đưa boss đi tiêm phòng ở phòng khám thú y, boss ngoan lắm không khóc.',
    'Ai có kinh nghiệm chọn hạt cho mèo thì chỉ mình với.',
    'Cún được nhận nuôi từ trạm cứu hộ, giờ đã khoẻ mạnh.',
    'Mỗi chiều đều dắt cún đi dạo quanh công viên.',
    'Nhìn boss ngủ là quên hết mệt mỏi cả ngày.',
    'Mèo nhà mình sợ tiếng sấm, cứ mưa là chui vào gầm giường.',
    'Đồ chơi mới mua cho cún chưa được một ngày đã hỏng.',
  ],
  game: [
    'Leo rank cả tối cuối cùng cũng lên được hạng mới.',
    'Đồ hoạ đẹp, chơi game cả tối không thấy giật.',
    'Đội hình này mình thấy khá mạnh, mọi người thử xem.',
    'Ai cùng chơi game thì kết bạn, tối nào mình cũng online.',
    'Game indie nhỏ mà chơi xong vẫn nhớ mãi.',
    'Giải esports cuối tuần xem hồi hộp đến phút cuối.',
    'Mình chơi game để thư giãn, không quá nặng chuyện thắng thua.',
    'Phiên bản game mới cân bằng lại nhân vật khá hợp lý.',
  ],
  'khởi nghiệp': [
    'Tháng đầu doanh thu chưa nhiều nhưng khách quay lại đông.',
    'Bài học lớn nhất là phải giữ dòng tiền thật chặt.',
    'Cố vấn của mình khuyên tập trung vào một nhóm khách hàng.',
    'Đội ngũ startup chỉ có 3 người nhưng ai cũng nhiệt huyết.',
    'Làm marketing tốn kém nhưng không thể bỏ qua.',
    'Thất bại lần đầu giúp mình hiểu thị trường và khách hàng rõ hơn.',
    'Ai đang khởi nghiệp thì kết nối để học hỏi lẫn nhau nhé.',
    'Mục tiêu năm tới là mở thêm một kênh bán hàng online.',
  ],
  'làm vườn': [
    'Chỉ cần tưới nước buổi sáng và để chỗ nhiều nắng.',
    'Đất trộn thêm phân hữu cơ nên cây lên rất nhanh.',
    'Mấy chậu rau trên sân thượng ăn mãi không hết.',
    'Hoa nở đúng dịp cuối tuần, nhìn mà vui cả ngày.',
    'Ai có hạt giống thì đổi với mình nhé.',
    'Sen đá dễ trồng, người bận rộn cũng chăm được.',
    'Mình tự làm giàn cho dây leo bằng tre cũ.',
    'Mùa mưa nhớ kê chậu cao để cây không bị úng.',
  ],
  'làm đẹp': [
    'Da mình dạng hỗn hợp, dùng loại này thấy hợp.',
    'Quan trọng nhất vẫn là kem chống nắng mỗi ngày.',
    'Chu trình skincare buổi tối của mình chỉ 4 bước.',
    'Son màu này đi làm hay đi chơi đều hợp.',
    'Ngủ đủ giấc và uống nhiều nước giúp da đẹp hơn hẳn.',
    'Mỹ phẩm mình dùng đều là hàng chính hãng.',
    'Ai da nhạy cảm thì nên thử trước ở vùng da nhỏ.',
    'Kiểu tóc mới giúp mình tự tin hơn nhiều.',
  ],
  'gia đình': [
    'Cả nhà quây quần bên mâm cơm là hạnh phúc nhất.',
    'Bé nhà mình hôm nay biết tự xúc ăn rồi.',
    'Cuối tuần về quê thăm ông bà, vui không kể xiết.',
    'Ba mẹ đã già, mình muốn dành nhiều thời gian hơn cho ba mẹ.',
    'Con gái vẽ tặng mẹ một bức tranh nhỏ.',
    'Kỷ niệm 10 năm ngày cưới, cả nhà đi ăn tối cùng nhau.',
    'Mẹ bỉm sữa nào cũng vất vả nhưng nhìn con lớn là vui.',
    'Ngôi nhà nhỏ nhưng lúc nào cũng rộn tiếng cười.',
  ],
};

/** Bài dài hơn: câu mở đầu + câu chính + một câu kể thêm (khác câu chính) + câu kết. Dòng trống tách các ý. */
export function composeTopicText(topic: string, mainLine: string) {
  const parts: string[] = [];
  const opener = pick(OPENERS);
  if (opener) parts.push(opener);
  parts.push(mainLine);
  const extras = TOPIC_EXTRAS[topic] ?? [];
  if (extras.length > 0 && chance(0.85)) parts.push(pick(extras));
  const closer = pick(CLOSERS);
  if (closer) parts.push(closer);
  return parts.join(' ');
}

// ---------- Trạng thái ngắn và trích dẫn ----------

const STATUS_TIMES = ['Sáng thứ Hai', 'Trưa nay', 'Chiều thứ Sáu', 'Tối Chủ nhật', 'Nửa đêm rồi', 'Sáng sớm', 'Giữa tuần', 'Cuối tháng', 'Đầu tuần', 'Tối thứ Bảy'];
export const STATUS_MOODS = [
  'mà vẫn còn deadline 😮‍💨',
  'trời mưa rả rích, chỉ muốn ở nhà ☔',
  'ngồi nhìn mưa ngoài cửa sổ 🌧️',
  'vươn vai một cái là tỉnh hẳn 🙆',
  'đói quá, ai rủ đi ăn không? 🍜',
  'cuối cùng cũng xong việc 🎉',
  'trời nóng chảy mỡ 🥵',
  'nhớ nhà ghê 🥲',
  'thấy mình làm được nhiều việc ghê ☀️',
  'chỉ muốn ngủ thêm 5 phút 😴',
  'đi dạo một vòng cho khuây khoả 🚶',
  'dọn nhà xong thấy nhẹ cả người 🧹',
  'vừa nhận tin vui, muốn khoe ngay 😆',
  'ai còn thức thì điểm danh nào 🙋',
  'tự thưởng cho mình một buổi nghỉ ngơi 🛋️',
];

/** Câu nói thêm sau trạng thái (chuỗi rỗng = không thêm). */
export const STATUS_TAILS = ['', '', '', 'Mọi người thì sao?', 'Haha.', 'Mai tính tiếp.', 'Thôi kệ, vui là chính.', 'Có ai giống mình không?', 'Chúc mọi người buổi tối vui vẻ.', 'Ghi lại cho nhớ.'];

/** Trạng thái ngắn ghép từ thời điểm + tâm trạng + (đôi khi) một câu nói thêm (10 × 15 × 10 cách). */
export function shortStatus() {
  const status = `${pick(STATUS_TIMES)}, ${pick(STATUS_MOODS)}`;
  const tail = pick(STATUS_TAILS);
  if (!tail) return status;
  return `${status} ${tail}`;
}

const QUOTES = [
  'Hành trình vạn dặm bắt đầu từ một bước chân.',
  'Điều quan trọng không phải là bạn ngã bao nhiêu lần, mà là bạn đứng dậy bao nhiêu lần.',
  'Làm việc bạn yêu thích và bạn sẽ không phải làm việc ngày nào trong đời.',
  'Hạnh phúc không phải đích đến, mà là cách ta đi.',
  'Mỗi ngày là một trang giấy trắng, hãy viết thật đẹp.',
  'Chậm mà chắc còn hơn nhanh mà ẩu.',
  'Người thành công là người không bỏ cuộc.',
  'Hãy tử tế, vì ai cũng đang chiến đấu với điều gì đó.',
  'Không có áp lực, không có kim cương.',
  'Đọc sách là cách đi xa nhất mà không cần rời nhà.',
  'Biết đủ là hạnh phúc.',
  'Hôm nay vất vả, ngày mai sẽ nhẹ nhàng hơn.',
];
export const QUOTE_NOTES = [
  '',
  'Câu này đọc mỗi sáng để có thêm động lực.',
  'Tự nhắc bản thân trong những ngày mệt mỏi.',
  'Chép lại từ cuốn sổ tay cũ.',
  'Ai cũng cần nghe câu này ít nhất một lần.',
  'Gửi tới những ai đang cố gắng.',
  'Thấy đúng quá nên chia sẻ.',
  'Đọc được ở đâu đó mà nhớ mãi.',
  'Câu nói yêu thích của mình trong năm nay.',
  'Dán lên bàn làm việc để nhìn mỗi ngày.',
  'Bố mình hay nói câu này.',
  'Hôm nay cần nhắc lại điều này.',
];

/** Một trích dẫn trong ngoặc kép, có thể kèm một câu cảm nhận. */
export function quoteText() {
  const note = pick(QUOTE_NOTES);
  const quote = `"${pick(QUOTES)}"`;
  if (!note) return quote;
  return `${quote}\n${note}`;
}

// ---------- Check-in ----------

/** Câu check-in; {c} là tên thành phố. */
export const CHECKIN_LINES = [
  'Đang có mặt tại {c}, không khí hôm nay thật dễ chịu!',
  'Một ngày thong thả ở {c}, chụp vài tấm làm kỷ niệm.',
  'Lần đầu ghé {c}, ấn tượng hơn mình tưởng nhiều.',
  'Cuối tuần trốn lên {c} nạp lại năng lượng.',
  'Quay lại {c} sau 2 năm, nhiều thứ đổi khác quá.',
  'Công tác ở {c} mà tranh thủ đi dạo được một vòng.',
  'Sáng nay ở {c} trời đẹp, đi bộ mà không thấy mỏi.',
  'Ghé {c} thăm bạn cũ, nói chuyện quên cả giờ.',
];

/** Một điều nhỏ đáng nhớ về từng thành phố (đi kèm câu check-in). */
const CITY_NOTES: Record<string, string[]> = {
  'Hà Nội': ['Phố cổ buổi tối vẫn nhộn nhịp như xưa.', 'Bát bún chả đầu ngày đúng vị.', 'Hồ Gươm sáng sớm yên bình lạ.'],
  'TP. Hồ Chí Minh': ['Sài Gòn lúc nào cũng tấp nập.', 'Cà phê vỉa hè là đặc sản không thể bỏ.', 'Tối lên phố đi bộ Nguyễn Huệ ngắm đèn.'],
  'Đà Nẵng': ['Cầu Rồng phun lửa tối cuối tuần.', 'Biển Mỹ Khê sạch và trong.', 'Mì Quảng ở đây ngon khó cưỡng.'],
  'Hải Phòng': ['Bánh đa cua thơm nức.', 'Đi dạo cảng chiều tà rất đẹp.', 'Người Hải Phòng nói chuyện thẳng mà dễ mến.'],
  'Cần Thơ': ['Chợ nổi Cái Răng từ 5 giờ sáng.', 'Miệt vườn trái cây trĩu cành.', 'Lẩu mắm miền Tây đậm đà.'],
  'Huế': ['Đại Nội cổ kính và trầm mặc.', 'Chè Huế nhiều loại ăn không hết.', 'Sông Hương chiều nay lặng gió.'],
  'Nha Trang': ['Nước biển xanh trong vắt.', 'Hải sản tươi mà giá hợp lý.', 'Đi cáp treo ngắm vịnh rất đã.'],
  'Đà Lạt': ['Sương sớm phủ kín đồi thông.', 'Ly sữa đậu nành nóng ở chợ đêm.', 'Khí trời se lạnh dễ chịu.'],
  'Vũng Tàu': ['Bánh khọt giòn rụm.', 'Hoàng hôn ở Bãi Sau đẹp mê.', 'Leo ngọn hải đăng ngắm toàn thành phố.'],
  'Hội An': ['Phố cổ lung linh đèn lồng.', 'Cao lầu đúng vị khó quên.', 'Thả đèn hoa đăng trên sông Hoài.'],
  'Sa Pa': ['Ruộng bậc thang mùa lúa chín vàng.', 'Trời lạnh, ăn đồ nướng là nhất.', 'Mây trôi ngang lưng núi.'],
  'Phú Quốc': ['Hoàng hôn Sunset Town tuyệt đẹp.', 'Gỏi cá trích tươi rói.', 'Bãi Sao cát trắng mịn.'],
};

/** Câu check-in hoàn chỉnh cho một thành phố: câu chính + (thường có) một điều đáng nhớ về nơi đó. */
export function checkinText(city: string) {
  const line = pick(CHECKIN_LINES).replace('{c}', city);
  const notes = CITY_NOTES[city] ?? [];
  if (notes.length === 0 || !chance(0.8)) return line;
  return `${line} ${pick(notes)}`;
}

// ---------- Bài của trang ----------

/** Sản phẩm / dịch vụ tiêu biểu của từng trang (để bài thông báo nhắc đúng ngành của trang). */
export const PAGE_PRODUCTS: Record<string, string[]> = {
  'Tiệm bánh Hạnh Phúc': ['bánh kem bắp', 'bánh mì hoa cúc', 'bánh su kem', 'bánh bông lan trứng muối'],
  'Cà phê Góc Phố': ['cà phê muối', 'bạc xỉu', 'trà đào cam sả', 'cold brew'],
  'Tin công nghệ 24h': ['bản tin điện thoại mới', 'bài so sánh laptop sinh viên', 'mẹo bảo mật tài khoản', 'tổng hợp ứng dụng hay'],
  'Nhà sách Trẻ': ['tủ sách kỹ năng', 'sách thiếu nhi', 'tiểu thuyết mới về', 'bộ truyện tranh có chữ ký tác giả'],
  'Phòng gym Fit+': ['gói tập 3 tháng', 'lớp yoga buổi sáng', 'buổi tập thử miễn phí', 'chương trình giảm mỡ 8 tuần'],
  'Studio Ảnh Cưới': ['gói chụp ngoại cảnh', 'album cưới phong cách Hàn', 'chụp ảnh gia đình', 'gói chụp kỷ yếu'],
  'Quán phở Gia Truyền': ['phở bò tái lăn', 'phở gà ta', 'quẩy giòn', 'phở trộn'],
  'Thời trang Minimal': ['áo sơ mi linen', 'quần âu ống suông', 'bộ sưu tập thu đông', 'váy công sở'],
  'Học viện Lập trình': ['khoá React cơ bản', 'lớp Python cho người mới', 'buổi workshop Git', 'khoá luyện phỏng vấn'],
  'Du lịch Việt Xanh': ['tour Sa Pa 3 ngày', 'tour miền Tây sông nước', 'combo Phú Quốc', 'tour Đà Lạt săn mây'],
  'Cửa hàng Hoa Tươi': ['bó hoa hồng Ecuador', 'giỏ hoa chúc mừng', 'hoa cưới cầm tay', 'lẵng hoa khai trương'],
  'Podcast Chuyện Đêm': ['tập mới về tình bạn', 'số đặc biệt cuối năm', 'buổi trò chuyện với khách mời', 'chuyên mục thư bạn nghe đài'],
  'Nhạc viện Mini': ['lớp piano thiếu nhi', 'khoá guitar đệm hát', 'buổi biểu diễn của học viên', 'lớp thanh nhạc'],
  'Điện máy Số 1': ['máy lọc không khí', 'tủ lạnh tiết kiệm điện', 'nồi chiên không dầu', 'máy giặt cửa trước'],
  'Spa Thư Giãn': ['liệu trình chăm sóc da', 'gói massage đá nóng', 'xông hơi thảo dược', 'chăm sóc tóc'],
  'Nội thất Gỗ Ấm': ['bàn làm việc gỗ sồi', 'kệ sách treo tường', 'ghế thư giãn', 'tủ quần áo âm tường'],
  'Tiệm Sửa Xe Anh Ba': ['bảo dưỡng xe định kỳ', 'thay nhớt chính hãng', 'vá lốp tận nơi', 'kiểm tra phanh miễn phí'],
  'Kênh Review Phim': ['review phim chiếu rạp tuần này', 'top phim đáng xem cuối tuần', 'bàn luận cái kết', 'phim hoạt hình cho cả nhà'],
  'Trường Mầm Non Hoa Mai': ['lớp năng khiếu vẽ', 'ngày hội gia đình', 'chương trình tiếng Anh cho bé', 'buổi tham quan trường'],
  'Thú Y Pet Care': ['tiêm phòng cho chó mèo', 'gói khám sức khoẻ định kỳ', 'dịch vụ tắm và cắt tỉa lông', 'triệt sản cho mèo'],
};

/** Mẫu bài của trang; {sp} = sản phẩm / dịch vụ, {n} = con số, {c} = thành phố, {d} = ngày trong tuần. */
const PAGE_TEMPLATES = [
  'Khai trương chi nhánh mới tại {c}! 🎉 Giảm {n}% {sp} cho 100 khách đầu tiên.',
  'Lịch hoạt động tuần này: {d} có {sp}, mời mọi người ghé thăm.',
  '{sp} đã có mặt! Xem chi tiết ở phần bình luận 👇',
  'Cảm ơn {n}.000 lượt theo dõi! Tri ân bằng ưu đãi {sp} trong tuần này.',
  'Câu chuyện đằng sau {sp}: từ ý tưởng nhỏ tới sản phẩm được yêu thích.',
  'Góc khách hàng: những phản hồi đáng nhớ nhất về {sp} tháng này.',
  'Chỉ còn {n} suất ưu đãi {sp}, nhanh tay đăng ký nhé!',
  '{d} này có chương trình đặc biệt: mua {sp} tặng kèm quà nhỏ 🎁',
  'Mọi người thích {sp} vị / kiểu nào nhất? Bình luận để bên mình biết nhé.',
  'Giới thiệu {sp} — được nhiều khách hỏi nhất trong tháng qua.',
];
const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const PAGE_CITIES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Cần Thơ', 'Hải Phòng', 'Nha Trang'];

/** Một bài thông báo của trang, nhắc đúng sản phẩm / dịch vụ của trang. */
export function pageAnnouncement(pageName: string) {
  const products = PAGE_PRODUCTS[pageName] ?? ['sản phẩm mới'];
  return pick(PAGE_TEMPLATES)
    .replace('{sp}', pick(products))
    .replace('{n}', String(randInt(5, 50)))
    .replace('{c}', pick(PAGE_CITIES))
    .replace('{d}', pick(WEEKDAYS));
}

// ---------- Nhóm ----------

/** Tên gốc của nhóm theo từng chủ đề; ghép thêm phần đuôi ở GROUP_SUFFIXES để có hàng trăm tên khác nhau. */
export const GROUP_STEMS: Record<string, string[]> = {
  'du lịch': ['Hội mê xê dịch', 'Săn vé máy bay giá rẻ', 'Cắm trại cuối tuần', 'Du lịch bụi', 'Review homestay', 'Trekking và leo núi'],
  'ẩm thực': ['Hội ghiền ăn vặt', 'Bếp nhà mình', 'Săn quán ngon', 'Làm bánh tại gia', 'Ăn chay mỗi tuần', 'Trà và cà phê'],
  'công nghệ': ['Hội lập trình viên', 'Góc build PC', 'Điện thoại và phụ kiện', 'Dân làm web', 'Học dữ liệu', 'Bàn phím cơ'],
  'âm nhạc': ['Hội yêu nhạc Trịnh', 'Tập đàn mỗi ngày', 'Nghe nhạc vinyl', 'Ban nhạc phòng trọ', 'Karaoke cuối tuần', 'Nhạc không lời'],
  'thể thao': ['Hội chạy bộ', 'Cầu lông giao lưu', 'Đạp xe đường dài', 'Tập gym tại nhà', 'Bơi lội mùa hè', 'Bóng rổ đường phố'],
  sách: ['Mọt sách', 'Đổi sách cũ', 'Đọc sách mỗi tối', 'Tiểu thuyết trinh thám', 'Sách kỹ năng sống', 'Thư viện chia sẻ'],
  'phim ảnh': ['Hội mê phim Hàn', 'Phim kinh dị', 'Cày series', 'Phim hoạt hình', 'Bàn luận phim chiếu rạp', 'Phim tài liệu'],
  'nhiếp ảnh': ['Chụp ảnh bằng điện thoại', 'Máy ảnh film', 'Săn ảnh hoàng hôn', 'Chân dung đường phố', 'Chỉnh màu ảnh', 'Nhiếp ảnh du lịch'],
  'học tập': ['Ôn thi IELTS', 'Học tiếng Nhật', 'Sinh viên năm nhất', 'Học bổng du học', 'Tự học lập trình', 'Học nhóm online'],
  'thú cưng': ['Hội nuôi mèo', 'Cún cưng', 'Cứu hộ chó mèo', 'Thú cưng nhỏ', 'Chăm sóc thú cưng', 'Mèo béo'],
  game: ['Leo rank cùng nhau', 'Game indie', 'Hội chơi game mobile', 'Game chiến thuật', 'Esports Việt', 'Game cổ điển'],
  'khởi nghiệp': ['Kinh doanh online', 'Startup công nghệ', 'Tài chính cá nhân', 'Bán hàng đa kênh', 'Cố vấn khởi nghiệp', 'Freelancer'],
  'làm vườn': ['Trồng rau sạch', 'Hội yêu sen đá', 'Hoa hồng ban công', 'Cây cảnh văn phòng', 'Vườn nhỏ trong nhà', 'Trồng cây thuỷ canh'],
  'làm đẹp': ['Chăm da mỗi ngày', 'Trang điểm tự nhiên', 'Tóc đẹp', 'Mỹ phẩm thiên nhiên', 'Nail xinh', 'Làm đẹp cho người bận rộn'],
  'gia đình': ['Mẹ bỉm sữa', 'Ba và con', 'Ăn dặm cho bé', 'Gia đình trẻ', 'Dạy con tại nhà', 'Nhà có hai bé'],
};

/** Phần đuôi ghép sau tên gốc (thành phố, lứa tuổi, trình độ...). */
export const GROUP_SUFFIXES = ['Hà Nội', 'Sài Gòn', 'Đà Nẵng', 'Cần Thơ', 'miền Tây', 'Gen Z', 'cho người mới', 'Việt Nam', 'Huế', 'Hải Phòng'];

/** Mẫu mô tả nhóm; {name} = tên nhóm, {topic} = chủ đề. */
const GROUP_DESCRIPTIONS = [
  'Nơi những người yêu {topic} gặp nhau, chia sẻ kinh nghiệm và hỏi đáp mỗi ngày.',
  '{name} — cộng đồng thân thiện, ai mới cũng được hướng dẫn tận tình.',
  'Chia sẻ, học hỏi và kết bạn cùng những người có chung đam mê {topic}.',
  'Nhóm lập ra để mọi người trao đổi về {topic}, không quảng cáo, không spam.',
  'Mỗi tuần nhóm có chủ đề thảo luận mới về {topic}. Mời bạn tham gia!',
];

/** Nội quy nhóm: chọn 3–4 điều từ danh sách. */
const GROUP_RULES = [
  'Tôn trọng mọi người',
  'Không quảng cáo, bán hàng khi chưa được phép',
  'Đăng đúng chủ đề của nhóm',
  'Không đăng nội dung sai sự thật',
  'Ghi rõ nguồn khi chia sẻ lại',
  'Không spam bình luận',
];

/** Mô tả và nội quy cho một nhóm. */
export function groupDescription(name: string, topic: string) {
  const description = pick(GROUP_DESCRIPTIONS).replace('{name}', name).replace('{topic}', topic);
  return { description, rules: sample(GROUP_RULES, randInt(3, 4)) };
}

// ---------- Tin nhắn ----------

/** Câu chat qua lại giữa bạn bè. */
export const CHAT_LINES = [
  'Ê cuối tuần này rảnh không?',
  'Rảnh nè, đi đâu?',
  'Đi cà phê rồi đi dạo một vòng đi.',
  'Ok, mấy giờ?',
  '9 giờ sáng nhé, chỗ cũ.',
  'Hôm qua xem phim gì vậy?',
  'Phim hay lắm, mai kể cho nghe.',
  'Gửi mình file hôm trước với.',
  'Đây nha, xem thử rồi góp ý giúp mình.',
  'Cảm ơn nhiều nha 😄',
  'Sinh nhật vui vẻ nhé! 🎂',
  'Tối nay ăn gì đây?',
  'Lẩu đi, trời mưa ăn lẩu là hợp.',
  'Nhớ mang theo áo mưa nha.',
  'Tới nơi chưa?',
  'Sắp tới rồi, kẹt xe xíu.',
  'Haha đúng rồi đó 😂',
  'Mai họp lúc mấy giờ nhỉ?',
  '2 giờ chiều, phòng họp tầng 3.',
  'Ok, mình sẽ chuẩn bị slide.',
];

/** Câu khách hỏi trang và câu trang trả lời. */
export const PAGE_CHAT = {
  questions: ['Shop ơi còn hàng không ạ?', 'Cho mình hỏi giá với ạ.', 'Bên mình có giao hàng tận nơi không?', 'Cuối tuần có mở cửa không ạ?', 'Mình muốn đặt lịch trước được không?', 'Chương trình khuyến mãi tới khi nào vậy ạ?'],
  answers: ['Dạ còn ạ, bạn cần mấy phần ạ?', 'Dạ bên mình gửi bảng giá ạ, bạn xem giúp mình nhé.', 'Dạ có ạ, nội thành giao trong 2 giờ.', 'Dạ bên mình mở cửa cả tuần từ 8 giờ sáng ạ.', 'Dạ được ạ, bạn để lại thời gian mong muốn nhé.', 'Dạ chương trình kéo dài tới hết tháng này ạ.'],
  thanks: ['Cảm ơn shop nhiều ạ!', 'Ok để mình ghé.', 'Tuyệt quá, mình đặt luôn nhé.'],
};

/** Ghi âm tiếng Việt thật (Lingua Libre trên Wikimedia Commons, giấy phép CC BY-SA) dùng làm tin nhắn thoại mẫu. */
export const VOICE_CLIPS = [
  'https://upload.wikimedia.org/wikipedia/commons/d/de/LL-Q9199_%28vie%29-Jessica_Nguyen_%28Pamputt%29-ng%C6%B0%E1%BB%9Di_b%E1%BA%A1n.wav',
  'https://upload.wikimedia.org/wikipedia/commons/8/87/LL-Q9199_%28vie%29-Jessica_Nguyen_%28Pamputt%29-hy_v%E1%BB%8Dng.wav',
  'https://upload.wikimedia.org/wikipedia/commons/b/bb/LL-Q9199_%28vie%29-Jessica_Nguyen_%28Pamputt%29-ngon.wav',
  'https://upload.wikimedia.org/wikipedia/commons/2/26/LL-Q9199_%28vie%29-Penn_Zero_MSSJ-ph%E1%BB%9F.wav',
  'https://upload.wikimedia.org/wikipedia/commons/0/07/LL-Q9199_%28vie%29-Penn_Zero_MSSJ-tr%C3%A0.wav',
  'https://upload.wikimedia.org/wikipedia/commons/c/c6/LL-Q9199_%28vie%29-Jessica_Nguyen_%28Pamputt%29-u%E1%BB%91ng.wav',
];

/** Tên sự kiện theo chủ đề nhóm / trang; {x} là một chi tiết ngẫu nhiên. */
export const EVENT_TITLES = [
  'Buổi gặp mặt thành viên {x}',
  'Workshop chia sẻ kinh nghiệm {x}',
  'Offline cuối tuần {x}',
  'Giao lưu và kết bạn {x}',
  'Buổi livestream hỏi đáp {x}',
  'Ngày hội cộng đồng {x}',
];
/** Câu dẫn trước câu hỏi thăm dò (chuỗi rỗng = hỏi thẳng). */
export const POLL_INTROS = ['', '', 'Hỏi nhanh:', 'Khảo sát vui:', 'Mọi người ơi,', 'Tò mò chút:', 'Cho mình xin ý kiến:', 'Câu hỏi hôm nay:', 'Bình chọn giúp mình nhé:', 'Thử xem ai giống mình:'];
export const POLL_TAILS = ['', '', 'Bình luận lý do nữa nha!', 'Kết quả sẽ công bố cuối tuần.', 'Mỗi người chọn một nhé.', 'Tò mò quá đi.'];

/** Câu hỏi thăm dò kèm (đôi khi) câu dẫn và một câu nói thêm. */
export function pollQuestion(question: string) {
  const intro = pick(POLL_INTROS);
  let text = question;
  if (intro) text = `${intro} ${question}`;
  const tail = pick(POLL_TAILS);
  if (!tail) return text;
  return `${text} ${tail}`;
}

export const EVENT_PLACES = ['Cà phê Sách, Quận 1', 'Nhà văn hoá Thanh Niên', 'Công viên Thống Nhất', 'Online qua Google Meet', 'Hội trường tầng 5, toà nhà A', 'Phố đi bộ Hồ Gươm', 'Bờ biển Mỹ Khê'];

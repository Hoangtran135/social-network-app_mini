// KIỂM TRA DỮ LIỆU client gửi lên (req.body) trước khi vào route, dùng thư viện Zod.
// Không bao giờ tin dữ liệu từ trình duyệt: người dùng có thể gửi thẳng request sai, thiếu hoặc độc hại.
//
// Cách dùng:  router.post('/x', validate(tenSchema), handler)
// Mỗi "schema" là bộ luật cho dữ liệu của một API, chia theo chức năng ở các file bên dưới.

export * from './validate';
export * from './account';
export * from './posts';
export * from './messages';
export * from './pages';
export * from './groups';
export * from './admin';

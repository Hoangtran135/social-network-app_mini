import express, { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { requireAuth } from '../jwtAuth';

// Upload ảnh / video / ghi âm (tin nhắn thoại):
// - POST /api/upload (phải đăng nhập): nhận 1 tệp ở trường "file", lưu vào thư mục uploads/, trả về { url, name, size }
// - serveUploads: phục vụ các tệp đã upload tại đường dẫn /uploads/<tên tệp>

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Loại tệp được nhận → đuôi tệp khi lưu. Đuôi do SERVER chọn, không lấy từ tên tệp người dùng gửi:
// nếu lấy theo tên gốc thì kẻ xấu gửi "trang.html" khai là ảnh PNG sẽ biến thành một trang web chạy được script ngay trên tên miền của mình.
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/webm': '.weba',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
};

/** Loại tệp bỏ phần tham số phía sau (trình duyệt ghi âm gửi "audio/webm;codecs=opus"). */
function baseType(mimetype: string) {
  return mimetype.split(';')[0].trim();
}

const MAX_FILE_MB = 20;
const UNSUPPORTED_TYPE = 'Loại tệp không được hỗ trợ. Chỉ nhận ảnh (JPG, PNG, GIF, WebP), video (MP4, WebM, MOV) hoặc ghi âm.';

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    // Đặt tên mới = thời gian + số ngẫu nhiên + đuôi theo loại tệp (tránh trùng tên và tên tệp độc hại)
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${EXTENSIONS[baseType(file.mimetype)]}`),
  }),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024 },
  defParamCharset: 'utf8', // mặc định là latin1: tên tệp tiếng Việt có dấu sẽ bị lỗi phông
  fileFilter: (_req, file, cb) =>
    Object.keys(EXTENSIONS).includes(baseType(file.mimetype)) ? cb(null, true) : cb(new Error(UNSUPPORTED_TYPE)),
});

/** Câu báo lỗi cho người dùng. Lỗi lạ (vd hết chỗ trên ổ đĩa) chỉ báo chung chung, không lộ đường dẫn trên server. */
function uploadErrorText(error: { code?: string; message?: string } | undefined) {
  if (error?.code === 'LIMIT_FILE_SIZE') return `Tệp quá lớn, tối đa ${MAX_FILE_MB} MB.`;
  if (error?.message === UNSUPPORTED_TYPE) return UNSUPPORTED_TYPE;
  return 'Không có tệp hợp lệ.';
}

export const uploadRouter = Router();

uploadRouter.post('/', requireAuth, (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err || !req.file) return res.status(400).json({ error: uploadErrorText(err) });
    res.json({ url: `/uploads/${req.file.filename}`, name: req.file.originalname, size: req.file.size });
  });
});

// "nosniff": không cho trình duyệt tự đoán loại tệp (chống chạy tệp độc hại giả làm ảnh)
export const serveUploads = express.static(UPLOADS_DIR, {
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
});

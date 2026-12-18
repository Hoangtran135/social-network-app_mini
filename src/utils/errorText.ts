import { ApiError } from './api';

/**
 * Câu báo lỗi để hiện cho người dùng: server có trả lời thì dùng đúng câu của server (vd "Email hoặc username đã được sử dụng."),
 * còn mất mạng / lỗi lạ thì dùng câu dự phòng.
 */
export function errorText(error: unknown, fallback = 'Không kết nối được tới máy chủ. Vui lòng thử lại.') {
  return error instanceof ApiError ? error.message : fallback;
}

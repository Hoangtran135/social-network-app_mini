import { UserModel } from '../../models/User';
import { containsRegex } from '../../utils/regex';

// Phần dùng chung của các route quản trị.

/** Các trường cần lấy khi chỉ muốn hiện "ai" (dùng với populate). */
export const PERSON_FIELDS = 'name username avatar';

/** Từ khoá tìm kiếm ?q= trên URL (đã bỏ khoảng trắng thừa; không có thì là chuỗi rỗng). */
export function searchText(value: unknown) {
  return String(value ?? '').trim();
}

/** Id những người có tên / username chứa từ khoá (tối đa 200 người). */
export async function findUserIdsByName(query: string) {
  const regex = containsRegex(query);
  const users = await UserModel.find({ $or: [{ name: regex }, { username: regex }] }).select('_id').limit(200);
  return users.map((user: { _id: unknown }) => user._id);
}

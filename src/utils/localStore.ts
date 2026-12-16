// Đọc / ghi dữ liệu nhỏ (dạng JSON) trong localStorage của trình duyệt.
// Mọi lỗi (chế độ riêng tư chặn localStorage, dữ liệu bị hỏng...) đều được bỏ qua:
// app vẫn chạy bình thường, chỉ là không nhớ được dữ liệu đó.

/** Đọc giá trị đã lưu; chưa có hoặc bị lỗi thì trả về `fallback`. */
export function readStored<T>(key: string, fallback: T): T {
  try {
    const text = localStorage.getItem(key);
    if (text === null) return fallback;
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

/** Lưu một giá trị (tự chuyển sang JSON). */
export function writeStored(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // không lưu được thì thôi
  }
}

/** Xoá giá trị đã lưu. */
export function removeStored(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // không xoá được thì thôi
  }
}

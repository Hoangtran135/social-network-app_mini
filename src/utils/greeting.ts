// Lời chào theo buổi trong ngày ở đầu bảng tin: "Chào buổi sáng, Hoàng 👋".

/** Lời chào theo giờ (giờ máy người dùng): 5h–10h sáng, 11h–12h trưa, 13h–17h chiều, còn lại là tối. */
export function greetingFor(now = new Date()) {
  const hour = now.getHours();
  if (hour >= 5 && hour <= 10) return 'Chào buổi sáng';
  if (hour >= 11 && hour <= 12) return 'Chào buổi trưa';
  if (hour >= 13 && hour <= 17) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/** Tên gọi của người Việt là chữ cuối cùng trong họ tên: "Trần Xuân Hoàng" → "Hoàng". */
export function givenName(fullName: string) {
  const words = fullName.trim().split(/\s+/);
  return words[words.length - 1];
}

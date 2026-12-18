// Cuộn thanh tab nằm ngang (dùng trong TabButton ở components/ui/Buttons.tsx).

/**
 * Cuộn NGANG thanh tab (khi thanh dài hơn màn hình, vd trên điện thoại) để thấy trọn nút đang chọn.
 * Chỉ đổi scrollLeft của thanh tab nên trang không bị cuộn dọc.
 */
export function scrollTabIntoView(button: HTMLElement) {
  const bar = button.parentElement;
  if (!bar) return;
  const buttonBox = button.getBoundingClientRect();
  const barBox = bar.getBoundingClientRect();
  const margin = 16; // chừa chút khoảng trống cho dễ nhìn
  if (buttonBox.left < barBox.left) bar.scrollLeft -= barBox.left - buttonBox.left + margin;
  if (buttonBox.right > barBox.right) bar.scrollLeft += buttonBox.right - barBox.right + margin;
}

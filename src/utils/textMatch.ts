// So khớp tên khi gõ tìm: không phân biệt hoa thường và dấu tiếng Việt, gõ "nguyen duc" vẫn ra "Nguyễn Đức".

/** Đổi sang chữ thường không dấu. normalize('NFD') tách "ễ" thành "e" + các dấu rời rồi bỏ dấu; riêng "đ" không tách được nên đổi tay. */
function withoutAccents(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd');
}

export function textMatches(text: string, query: string) {
  return withoutAccents(text).includes(withoutAccents(query));
}

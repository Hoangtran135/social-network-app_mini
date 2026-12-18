// Đếm và cộng dồn bằng Map (bảng tra "khoá → số"). Vd đếm số bạn chung của từng người: Map { 'id1' → 3, 'id2' → 1 }.

/** Cộng thêm `amount` vào ô `key`; ô chưa có thì coi như đang bằng 0. */
export function addTo(table: Map<string, number>, key: string, amount: number) {
  const current = table.get(key) ?? 0;
  table.set(key, current + amount);
}

/** Đổi kết quả gom nhóm của MongoDB [{ _id, count }, ...] thành bảng tra: id → số lượng. */
export function toCountMap(rows: { _id: unknown; count: number }[]) {
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

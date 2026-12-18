/** Dựng thăm dò ý kiến từ dữ liệu client gửi lên (đã qua zod): mỗi lựa chọn bắt đầu với 0 phiếu, hạn bình chọn tính từ lúc đăng. */
export function buildPoll(input?: { options: string[]; multiple: boolean; durationHours?: number }) {
  if (!input) return undefined;
  return {
    options: input.options.map((text) => ({ text, votes: [] })),
    multiple: input.multiple,
    endsAt: input.durationHours ? new Date(Date.now() + input.durationHours * 3_600_000) : undefined,
  };
}

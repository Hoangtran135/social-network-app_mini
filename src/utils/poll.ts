// Thăm dò ý kiến khi soạn bài: bản nháp, làm sạch trước khi gửi lên server.

export interface PollDraft {
  options: string[];
  multiple: boolean;
  durationHours?: number;
}

/** Thăm dò gửi lên server (đã làm sạch). */
export type PollInput = NonNullable<ReturnType<typeof cleanPoll>>;

export function emptyPoll(): PollDraft {
  return { options: ['', ''], multiple: false };
}

/** Thăm dò hợp lệ khi có ít nhất 2 lựa chọn không rỗng. */
export function cleanPoll(poll: PollDraft | null) {
  const options = (poll?.options ?? []).map((o) => o.trim()).filter(Boolean);
  return poll && options.length >= 2 ? { ...poll, options } : undefined;
}

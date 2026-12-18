import crypto from 'crypto';

// Mã bí mật trong link gửi qua email (đặt lại mật khẩu, xác minh email).
//
// Trong database KHÔNG lưu mã gốc mà chỉ lưu "bản băm" (hash) của nó. Từ bản băm không suy ngược ra được mã gốc,
// nên dù database bị lộ thì kẻ xấu cũng không ghép được link. Khi người dùng bấm link: băm mã họ gửi lên rồi so với bản đã lưu.

const HOUR_MS = 3_600_000;

function hash(text: string) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

/** Tạo mã mới. Trả về mã gốc (để đặt vào link) cùng bản băm và hạn dùng (để lưu vào database). */
export function createSecret(hoursValid: number) {
  const secret = crypto.randomBytes(32).toString('hex');
  return { secret, secretHash: hash(secret), expires: new Date(Date.now() + hoursValid * HOUR_MS) };
}

/** Mã người dùng gửi lên có đúng và còn hạn không. */
export function isSecretValid(secret: string, savedHash?: string, expires?: Date) {
  if (!savedHash || !expires) return false;
  return hash(secret) === savedHash && expires.getTime() > Date.now();
}

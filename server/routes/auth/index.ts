import { Router } from 'express';
import { accountRouter } from './account';
import { passwordRouter } from './password';
import { verifyEmailRouter } from './verifyEmail';

// API tài khoản (/api/auth):
//   account.ts     — đăng ký, đăng nhập, đăng xuất, lấy thông tin của mình
//   password.ts    — quên mật khẩu, đặt lại mật khẩu qua link gửi vào email
//   verifyEmail.ts — xác minh email bằng link sau khi đăng ký
//   secretLink.ts  — tạo và kiểm tra mã bí mật trong các link đó

export const authRouter = Router();

authRouter.use(accountRouter);
authRouter.use(passwordRouter);
authRouter.use(verifyEmailRouter);

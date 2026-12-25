import { Router } from 'express';
import { accountRouter } from './account';
import { passwordRouter } from './password';

// API tài khoản (/api/auth):
//   account.ts     — đăng ký, đăng nhập, đăng xuất, lấy thông tin của mình
//   password.ts    — quên mật khẩu, đặt lại mật khẩu qua link gửi vào email
//   secretLink.ts  — tạo và kiểm tra mã bí mật trong link đó

export const authRouter = Router();

authRouter.use(accountRouter);
authRouter.use(passwordRouter);

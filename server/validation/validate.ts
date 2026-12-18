import { ZodType } from 'zod';
import { Request, Response, NextFunction } from 'express';

/** Middleware: dữ liệu sai luật → trả lỗi 400; đúng → thay req.body bằng dữ liệu đã làm sạch (trim, giá trị mặc định). */
export function validate(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Dữ liệu không hợp lệ.',
        details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    req.body = result.data;
    next();
  };
}

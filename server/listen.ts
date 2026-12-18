import type http from 'http';

/**
 * Mở cổng cho HTTP server (dùng ở server.ts).
 * Không mở được — vd cổng đang bị một chương trình khác dùng — thì in rõ lý do rồi THOÁT tiến trình với mã 1.
 * Nếu không thoát, tiến trình vẫn 'sống' (Vite, kết nối MongoDB còn giữ nó) nhưng không phục vụ được ai, rất khó phát hiện;
 * khi chạy bằng PM2 thì PM2 thấy tiến trình thoát sẽ báo lỗi / khởi động lại thay vì tưởng app vẫn chạy bình thường.
 */
export function listenOrExit(httpServer: http.Server, port: number) {
  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    const reason = err.code === 'EADDRINUSE' ? `cổng ${port} đang bị chương trình khác dùng` : err.message;
    console.error(`Không mở được server: ${reason}`);
    process.exit(1);
  });
  httpServer.listen(port, '0.0.0.0', () => console.log(`Server đang chạy tại http://localhost:${port}`));
}

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    // Không theo dõi báo cáo độ phủ và file test: chạy `npm run test:coverage` không làm trang web đang mở bị tải lại liên tục
    watch: { ignored: ['**/coverage/**', '**/tests/**'] },
  },
  build: {
    rollupOptions: {
      output: {
        // Tách thư viện ra file riêng (ít thay đổi): sửa code app thì trình duyệt vẫn dùng lại bản thư viện đã cache
        manualChunks: {
          react: ['react', 'react-dom', 'react-dom/client', 'react-router', 'react-router-dom'],
          vendor: ['socket.io-client', 'lucide-react'],
        },
      },
    },
  },
});

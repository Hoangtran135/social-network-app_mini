// Kiểu dữ liệu dùng chung ở giao diện, phải khớp với JSON mà server trả về (xem server/format/).
// Nhờ file này, nơi dùng chỉ cần: import { User, Post } from '../types';

export * from './user';
export * from './post';
export * from './chat';
export * from './notification';
export * from './group';
export * from './page';
export * from './search';
export * from './admin';

import { Socket } from 'socket.io-client';

/** Bảng "tên sự kiện → hàm xử lý" để đăng ký với socket.on. */
export type EventHandlers = Record<string, Parameters<Socket['on']>[1]>;

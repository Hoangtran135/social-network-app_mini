import { describe, it, expect, vi, afterEach } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { listenOrExit } from '../../server/listen';

// Không gọi process.exit thật (sẽ tắt luôn bộ test) — chỉ ghi lại là đã được gọi với mã nào
const mockExit = () => vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
const mockConsole = (method: 'log' | 'error') => vi.spyOn(console, method).mockImplementation(() => {});

/** Lấy một cổng đang trống: mở cổng ngẫu nhiên (cổng 0), đọc số cổng rồi đóng lại. */
async function freePort() {
  const probe = http.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '0.0.0.0', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

const closeServer = (server: http.Server) => new Promise((resolve) => server.close(resolve));

afterEach(() => vi.restoreAllMocks());

describe('listenOrExit: mở cổng cho server', () => {
  it('cổng trống → lắng nghe được, in địa chỉ, không thoát', async () => {
    const log = mockConsole('log');
    const exit = mockExit();
    const port = await freePort();
    const server = http.createServer();
    listenOrExit(server, port);
    await vi.waitFor(() => expect(server.listening).toBe(true));
    expect(log).toHaveBeenCalledWith(`Server đang chạy tại http://localhost:${port}`);
    expect(exit).not.toHaveBeenCalled();
    await closeServer(server);
  });

  it('cổng đang bị chương trình khác dùng → báo rõ lý do và thoát với mã 1 (không treo)', async () => {
    const error = mockConsole('error');
    const exit = mockExit();
    const port = await freePort();
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(port, '0.0.0.0', resolve));
    const server = http.createServer();
    listenOrExit(server, port);
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
    expect(error).toHaveBeenCalledWith(`Không mở được server: cổng ${port} đang bị chương trình khác dùng`);
    expect(server.listening).toBe(false);
    await closeServer(blocker);
  });

  it('lỗi khác (vd không có quyền mở cổng) → in nguyên thông báo lỗi và thoát với mã 1', async () => {
    const error = mockConsole('error');
    mockConsole('log');
    const exit = mockExit();
    const server = http.createServer();
    listenOrExit(server, await freePort());
    server.emit('error', Object.assign(new Error('permission denied'), { code: 'EACCES' }));
    expect(error).toHaveBeenCalledWith('Không mở được server: permission denied');
    expect(exit).toHaveBeenCalledWith(1);
    await vi.waitFor(() => expect(server.listening).toBe(true));
    await closeServer(server);
  });
});

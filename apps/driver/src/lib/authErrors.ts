import { ApiClientError } from '@ridefood/api';

/** 401 / JWT hết hạn / thiếu phiên — không phải «chưa nộp giấy tờ». */
export function isAuthFailure(error: unknown): boolean {
  if (error instanceof ApiClientError) {
    if (error.status === 401 || error.status === 403) return true;
    const code = String(error.code ?? '').toLowerCase();
    if (code.includes('jwt') || code.includes('unauthorized') || code.includes('session')) {
      return true;
    }
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes('phiên đăng nhập') ||
      msg.includes('hết hạn') ||
      msg.includes('jwt') ||
      msg.includes('unauthorized') ||
      msg.includes('not authenticated') ||
      msg.includes('refresh')
    );
  }
  return false;
}

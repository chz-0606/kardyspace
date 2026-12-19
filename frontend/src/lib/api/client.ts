/**
 * 统一后端 API 请求封装（v2）
 * - 默认携带 Cookie 凭证（credentials: 'include'）
 * - 所有写请求自动附加 X-CSRF-Token 头
 * - 支持 AbortSignal 防止快速切换页面/月份时的过期请求竞态
 * - 对 401/403 发出统一失效通知，方便前端平滑重登并保留草稿
 */

export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

let cachedCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  cachedCsrfToken = token;
}

export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  return `${API_BASE}${url}`;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, message: string, code = 'UNKNOWN') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && method !== 'GET') {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && cachedCsrfToken) {
    headers.set('X-CSRF-Token', cachedCsrfToken);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let detail = `请求失败 (${res.status})`;
    let code = res.status === 401 ? 'UNAUTHORIZED' : res.status === 403 ? 'FORBIDDEN' : 'ERROR';
    try {
      const payload = (await res.json()) as { detail?: string; code?: string };
      if (payload.detail) detail = payload.detail;
      if (payload.code) code = payload.code;
    } catch {
      // 非 JSON 错误体沿用默认文案
    }
    const isCredentialCheck =
      path.startsWith('/api/auth/login') ||
      (path.startsWith('/api/auth/change-password') && detail.includes('账号或密码'));
    if (res.status === 401 && !isCredentialCheck && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kardy-auth-expired'));
    }
    throw new ApiError(res.status, detail, code);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

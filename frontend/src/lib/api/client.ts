/**
 * 统一后端 API 请求封装
 * - 默认携带 Cookie 凭证（credentials: 'include'）
 * - 对所有非 GET 写请求自动附加 X-CSRF-Token 头
 * - 统一解析后端标准错误结构 { detail, code }
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

let cachedCsrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  cachedCsrfToken = token;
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
    let code = res.status === 401 ? 'UNAUTHORIZED' : 'ERROR';
    try {
      const payload = (await res.json()) as { detail?: string; code?: string };
      if (payload.detail) detail = payload.detail;
      if (payload.code) code = payload.code;
    } catch {
      // 非 JSON 错误体直接沿用默认文案
    }
    throw new ApiError(res.status, detail, code);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

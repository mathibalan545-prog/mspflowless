import type { ApiErrorPayload, PaginationMeta } from '../../shared/envelope.ts';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

let csrfTokenMemory = '';
let onUnauthorizedHandler: (() => void) | null = null;

export function setCsrfToken(token: string) {
  csrfTokenMemory = token;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedHandler = handler;
}

export function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      sp.set(key, String(val));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  skipAuthRedirect = false,
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && csrfTokenMemory) {
    headers.set('X-CSRF-Token', csrfTokenMemory);
  }

  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && !skipAuthRedirect && onUnauthorizedHandler) {
    onUnauthorizedHandler();
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    if (contentType.includes('application/json')) {
      const errBody = (await response.json()) as Partial<ApiErrorPayload>;
      const err = errBody.error;
      throw new ApiError(
        response.status,
        err?.code ?? 'REQUEST_FAILED',
        err?.message ?? 'Request failed',
        err?.fieldErrors,
      );
    }
    throw new ApiError(response.status, 'REQUEST_FAILED', `HTTP ${response.status}`);
  }

  if (contentType.includes('text/csv')) {
    return (await response.text()) as unknown as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, skipAuthRedirect = false) =>
    request<{ data: T }>(path, { method: 'GET' }, skipAuthRedirect).then((r) => r.data),

  getPaginated: <T>(path: string) =>
    request<{ data: T[]; meta: PaginationMeta }>(path, { method: 'GET' }),

  post: <T>(path: string, body?: unknown, skipAuthRedirect = false) =>
    request<{ data: T }>(
      path,
      {
        method: 'POST',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      skipAuthRedirect,
    ).then((r) => r.data),

  patch: <T>(path: string, body: unknown) =>
    request<{ data: T }>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  put: <T>(path: string, body: unknown) =>
    request<{ data: T }>(path, {
      method: 'PUT',
      body: JSON.stringify(body),
    }).then((r) => r.data),

  downloadCsv: async (path: string, filenameFallback: string) => {
    const csv = await request<string>(path, { method: 'GET' });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filenameFallback;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type UnauthorizedHandler = () => void;
type ReauthHandler = () => Promise<boolean>;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let reauthHandler: ReauthHandler | null = null;

export function registerApiHandlers(handlers: {
  onUnauthorized: UnauthorizedHandler;
  onReauthRequired: ReauthHandler;
}): () => void {
  unauthorizedHandler = handlers.onUnauthorized;
  reauthHandler = handlers.onReauthRequired;
  return () => {
    unauthorizedHandler = null;
    reauthHandler = null;
  };
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  options: { retryOnReauth?: boolean } = {}
): Promise<T> {
  const retryOnReauth = options.retryOnReauth ?? true;
  const headers = new Headers(init.headers);

  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (res.ok) {
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  let code = `HTTP_${res.status}`;
  let message = res.statusText || 'Request failed';
  try {
    const parsed = (await res.json()) as { error?: { code?: string; message?: string } };
    if (parsed.error?.code) code = parsed.error.code;
    if (parsed.error?.message) message = parsed.error.message;
  } catch {
    // Non-JSON response
  }

  const apiErr = new ApiError(res.status, code, message);

  const isAuthEndpoint = path.startsWith('/api/auth/');
  if (res.status === 401 && !isAuthEndpoint) {
    unauthorizedHandler?.();
    throw apiErr;
  }

  if (
    res.status === 403 &&
    code === 'TOTP_REQUIRED' &&
    !isAuthEndpoint &&
    retryOnReauth &&
    reauthHandler
  ) {
    const confirmed = await reauthHandler();
    if (confirmed) {
      return apiFetch<T>(path, init, { retryOnReauth: false });
    }
  }

  throw apiErr;
}

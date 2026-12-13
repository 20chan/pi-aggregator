export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function loginUrl(redirect = location.pathname + location.search) {
  return `/api/auth/login?redirect=${encodeURIComponent(redirect)}`;
}

/** Same-origin JSON call. The custom header is the server's CSRF check (Plugins/CsrfHeader.cs). */
export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const isForm = init.body instanceof FormData;
  const resp = await fetch(path, {
    method: init.method ?? 'GET',
    headers: {
      'X-Requested-With': 'agg',
      ...(init.body !== undefined && !isForm
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    body: isForm
      ? (init.body as FormData)
      : init.body !== undefined
        ? JSON.stringify(init.body)
        : undefined,
  });

  if (resp.status === 401) {
    location.href = loginUrl();
    throw new ApiError(401, 'not logged in');
  }
  if (!resp.ok) {
    const body = await resp.json().catch(() => null);
    throw new ApiError(
      resp.status,
      body?.error ?? body?.title ?? `${resp.status} ${resp.statusText}`,
    );
  }
  if (resp.status === 204) {
    return undefined as T;
  }

  return (await resp.json()) as T;
}

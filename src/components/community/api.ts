export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: 'POST' | 'PATCH'; body?: object; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: options.method ?? 'GET',
    headers: options.method ? { 'Content-Type': 'application/json' } : undefined,
    body: options.method ? JSON.stringify(options.body ?? {}) : undefined,
    cache: 'no-store',
    signal: options.signal,
  });
  const value = await response.json();
  if (!response.ok) throw new ApiError(response.status, value.error ?? 'The request could not be completed.');
  return value as T;
}

export function messageFor(error: unknown) {
  return error instanceof ApiError ? error.message : 'The preview could not connect. Try again.';
}

export type MemberView = {
  id: string; name: string; handle: string; cohort: 'teen' | 'adult'; role: 'member' | 'staff';
  canMessage: boolean; canPost: boolean; admin: boolean; followUp: string | null;
  application: 'draft' | 'pending' | 'approved' | 'declined' | 'needs_information'; requests: boolean;
};

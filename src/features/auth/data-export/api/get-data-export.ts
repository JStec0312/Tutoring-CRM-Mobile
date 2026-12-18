import type { ApiClient } from '@/shared/api/api-client';
import { ApiError } from '@/shared/api/api-error';

export async function getDataExport(api: ApiClient, signal: AbortSignal): Promise<string> {
  const data = await api.get<unknown>('/api/auth/data-export', { signal });
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(200, 'Response.InvalidJson');
  }
  return JSON.stringify(data, null, 2);
}

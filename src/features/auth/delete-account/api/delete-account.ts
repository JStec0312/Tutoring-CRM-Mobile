import type { ApiClient } from '@/shared/api/api-client';

type DeleteAccountResponse = { status: 'Deleted' };

export async function deleteAccount(api: ApiClient) {
  await api.delete<DeleteAccountResponse>('/api/users/me', {
    body: { confirmDeletion: true },
  });
}

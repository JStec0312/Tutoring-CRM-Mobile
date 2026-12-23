// @vitest-environment jsdom
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiProvider } from '@/shared/api/api-context';
import type { ApiClient } from '@/shared/api/api-client';
import { DeleteAccountSection } from '@/features/auth/delete-account';
import { createApiClient } from '@/shared/api/api-client';
import { deleteAccount } from '@/features/auth/delete-account/api/delete-account';

const session = vi.hoisted(() => ({
  generation: 0, listeners: new Set<() => void>(), signOut: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('react-native', () => vi.importActual('react-native-web'));
vi.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) }));
vi.mock('@/shared/session/AuthProvider', () => ({ useSessionManager: () => ({
  subscribe: (listener: () => void) => { session.listeners.add(listener); return () => { session.listeners.delete(listener); }; },
  getGeneration: () => session.generation,
  assertCurrent: (generation: number) => { if (generation !== session.generation) throw new Error('Session.Changed'); },
  signOut: session.signOut,
}) }));

afterEach(() => {
  cleanup(); vi.useRealTimers(); vi.clearAllMocks(); session.generation = 0; session.listeners.clear();
});

function setup(remove = vi.fn().mockResolvedValue({ status: 'Deleted' })) {
  render(<ApiProvider client={{ delete: remove } as unknown as ApiClient}><DeleteAccountSection /></ApiProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }));
  return remove;
}

function holdButton() {
  return screen.getByRole('button', { name: 'Hold for 3 seconds to delete account' });
}

it('sends an authenticated DELETE with the explicit confirmation body', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response('{"status":"Deleted"}', { status: 200 }));
  const api = createApiClient({ baseUrl: 'https://example.test', fetcher, session: {
    getGeneration: () => 0, assertCurrent: vi.fn(), getValidAccessToken: async () => 'access-token',
    refreshAfterUnauthorized: async () => null,
  } });
  await deleteAccount(api);
  expect(fetcher).toHaveBeenCalledWith('https://example.test/api/users/me', expect.objectContaining({
    method: 'DELETE', body: '{"confirmDeletion":true}',
  }));
  expect(fetcher.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer access-token');
});

it('does not delete on a click or a short hold and resets the full duration', async () => {
  vi.useFakeTimers();
  const remove = setup();
  fireEvent.click(holdButton());
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(2000));
  fireEvent.mouseUp(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0');
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(remove).not.toHaveBeenCalled();
});

it('deletes once after a full hold and clears the local session only after success', async () => {
  vi.useFakeTimers();
  let resolve!: (value: unknown) => void;
  const remove = setup(vi.fn(() => new Promise(done => { resolve = done; })));
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(3200));
  expect(remove).toHaveBeenCalledExactlyOnceWith('/api/users/me', { body: { confirmDeletion: true } });
  expect(session.signOut).not.toHaveBeenCalled();
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(remove).toHaveBeenCalledTimes(1);
  await act(async () => resolve({ status: 'Deleted' }));
  expect(session.signOut).toHaveBeenCalledTimes(1);
});

it('cancels a hold when the button loses focus or the section is closed', async () => {
  vi.useFakeTimers();
  const remove = setup();
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(1500));
  fireEvent.blur(holdButton());
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.mouseDown(holdButton(), { button: 0 });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel deletion' }));
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(remove).not.toHaveBeenCalled();
});

it('discards confirmation on an account change', async () => {
  vi.useFakeTimers();
  const remove = setup();
  fireEvent.mouseDown(holdButton(), { button: 0 });
  await act(() => vi.advanceTimersByTimeAsync(1500));
  act(() => { session.generation += 1; session.listeners.forEach(listener => listener()); });
  await act(() => vi.advanceTimersByTimeAsync(4000));
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Delete my account' })).toBeTruthy();
});

it('requires exact typed confirmation and keeps the session after a server error', async () => {
  const remove = setup(vi.fn().mockRejectedValue(new Error('offline')));
  fireEvent.click(screen.getByRole('button', { name: 'Use typed confirmation instead' }));
  const confirm = screen.getByRole('button', { name: 'Permanently delete account' });
  fireEvent.click(confirm);
  expect(remove).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Type DELETE to confirm' }), { target: { value: 'DELETE' } });
  fireEvent.click(confirm);
  await screen.findByRole('alert');
  expect(remove).toHaveBeenCalledTimes(1);
  expect(session.signOut).not.toHaveBeenCalled();
});

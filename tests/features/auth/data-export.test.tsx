// @vitest-environment jsdom
import { useEffect } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiProvider } from '@/shared/api/api-context';
import type { ApiClient } from '@/shared/api/api-client';
import { DataExportSection } from '@/features/auth/data-export';

const session = vi.hoisted(() => ({ generation: 0, listeners: new Set<() => void>() }));
vi.mock('react-native', () => vi.importActual('react-native-web'));
vi.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) }));
vi.mock('@/shared/session/AuthProvider', () => ({ useSessionManager: () => ({
  subscribe: (listener: () => void) => { session.listeners.add(listener); return () => { session.listeners.delete(listener); }; },
  getGeneration: () => session.generation,
}) }));
afterEach(() => { cleanup(); session.generation = 0; session.listeners.clear(); });

it('loads only on click, formats JSON safely and clears it on close', async () => {
  const get = vi.fn().mockResolvedValue({ schemaVersion: 1, account: { userName: '<script>example</script>' } });
  render(<ApiProvider client={{ get } as unknown as ApiClient}><DataExportSection /></ApiProvider>);
  expect(get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Export my data' }));
  await screen.findByText(/"schemaVersion": 1/);
  expect(get).toHaveBeenCalledWith('/api/auth/data-export', { signal: expect.any(AbortSignal) });
  expect(document.querySelector('script')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Close export' }));
  expect(screen.queryByText(/"schemaVersion": 1/)).toBeNull();
  expect(get.mock.calls[0][1].signal.aborted).toBe(true);
});

it('supports retry after failure', async () => {
  const get = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ schemaVersion: 1 });
  render(<ApiProvider client={{ get } as unknown as ApiClient}><DataExportSection /></ApiProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Export my data' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  await screen.findByText(/"schemaVersion": 1/);
  expect(get).toHaveBeenCalledTimes(2);
});

it('discards an old export when the session changes', async () => {
  const get = vi.fn().mockResolvedValue({ account: { userName: 'previous-account' } });
  render(<ApiProvider client={{ get } as unknown as ApiClient}><DataExportSection /></ApiProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Export my data' }));
  await screen.findByText(/previous-account/);
  const { act } = await import('@testing-library/react');
  act(() => { session.generation += 1; session.listeners.forEach(listener => listener()); });
  await waitFor(() => expect(screen.queryByText(/previous-account/)).toBeNull());
  expect(screen.getByRole('button', { name: 'Export my data' })).toBeTruthy();
});

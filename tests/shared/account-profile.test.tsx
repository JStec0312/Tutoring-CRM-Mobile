// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/shared/api/api-client';
import { ApiProvider } from '@/shared/api/api-context';
import { ProfileForm } from '@/shared/components/account-profile';

vi.mock('react-native', () => vi.importActual('react-native-web'));
vi.mock('@/shared/session/AuthProvider', () => ({ useAuth: () => ({ signOut: vi.fn() }) }));
vi.mock('expo-router', () => ({ useFocusEffect: vi.fn() }));

afterEach(cleanup);

it('edits only the username and sends the trimmed value', async () => {
  const put = vi.fn().mockResolvedValue(undefined);
  const api = { put } as unknown as ApiClient;
  render(<ApiProvider client={api}><ProfileForm profile={{ userName: 'student' }} /></ApiProvider>);

  expect(screen.getAllByRole('textbox')).toHaveLength(1);
  expect((screen.getByRole('textbox', { name: 'Username' }) as HTMLInputElement).value).toBe('student');
  fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), { target: { value: '  new-name  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

  await waitFor(() => expect(put).toHaveBeenCalledWith('/api/users/me/profile', { userName: 'new-name' }));
  await screen.findByText('Profile saved.');
});

it('does not save a blank username', () => {
  const put = vi.fn();
  const api = { put } as unknown as ApiClient;
  render(<ApiProvider client={api}><ProfileForm profile={{ userName: 'student' }} /></ApiProvider>);

  fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), { target: { value: '   ' } });
  const save = screen.getByRole('button', { name: 'Save profile' });
  expect(save.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(save);
  expect(put).not.toHaveBeenCalled();
});

// @vitest-environment jsdom
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiProvider } from '@/shared/api/api-context';
import type { ApiClient } from '@/shared/api/api-client';
import { LiveLessonMaterials } from '@/features/lessons/live-materials';
import { getDocumentAsync } from 'expo-document-picker';

vi.mock('react-native', () => vi.importActual('react-native-web'));
vi.mock('expo-document-picker', () => ({ getDocumentAsync: vi.fn() }));
vi.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) }));
vi.mock('@/features/tutor/materials/models/save-material-download', () => ({ saveMaterialDownload: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('uploads to the active lesson and refreshes only its materials and agreement-wide files', async () => {
  const get = vi.fn().mockResolvedValue([
    { materialId: 'shared', title: 'Shared', fileName: 'shared.pdf', lessonId: null },
    { materialId: 'other', title: 'Other lesson', fileName: 'other.pdf', lessonId: 'other' },
  ]);
  const post = vi.fn().mockResolvedValue({});
  vi.mocked(getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ name: 'test.pdf', uri: 'test', size: 4, lastModified: 0, file: new File(['test'], 'test.pdf', { type: 'application/pdf' }) }] });
  render(<ApiProvider client={{ get, post } as unknown as ApiClient}><LiveLessonMaterials agreementId="agreement" lessonId="active" /></ApiProvider>);
  await screen.findByText('Shared');
  expect(screen.queryByText('Other lesson')).toBeNull();
  fireEvent.change(screen.getByRole('textbox', { name: 'Material title' }), { target: { value: ' Test ' } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Choose file' }));
  });
  await screen.findByText('test.pdf');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Upload material' }).getAttribute('aria-disabled')).not.toBe('true'));
  fireEvent.click(screen.getByRole('button', { name: 'Upload material' }));
  await screen.findByText('Material uploaded.');
  expect(post).toHaveBeenCalledTimes(1);
  const [path, form] = post.mock.calls[0];
  expect(path).toBe('/api/learning-materials');
  expect(form.get('TutoringAgreementId')).toBe('agreement');
  expect(form.get('LessonId')).toBe('active');
  expect(form.get('Title')).toBe('Test');
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
});

it('rejects invalid files without uploading', async () => {
  const post = vi.fn();
  vi.mocked(getDocumentAsync).mockResolvedValue({ canceled: false, assets: [{ name: 'test.exe', uri: 'test', size: 4, lastModified: 0 }] });
  render(<ApiProvider client={{ get: vi.fn().mockResolvedValue([]), post } as unknown as ApiClient}><LiveLessonMaterials agreementId="agreement" lessonId="active" /></ApiProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Choose file' }));
  await screen.findByText('Choose a PDF, JPG or PNG file.');
  expect(post).not.toHaveBeenCalled();
});

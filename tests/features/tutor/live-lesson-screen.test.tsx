// @vitest-environment jsdom
import { TutorLiveLessonScreen } from '@/features/tutor/live-lesson/components/live-lesson-screen';
import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/shared/api/api-client';
import { ApiProvider } from '@/shared/api/api-context';
import { ApiError } from '@/shared/api/api-error';

vi.mock('@/shared/session/AuthProvider', () => ({ useSessionManager: () => ({ getGeneration: () => 0 }) }));
vi.mock('@/features/lessons/live-materials', () => ({ LiveLessonMaterials: () => <div>Lesson materials upload</div> }));

vi.mock('@/shared/video-call/components/lesson-video-call', () => ({ LessonVideoCall: () => <div>Video call</div> }));

vi.mock('@/shared/whiteboard/components/lesson-whiteboard', () => ({ LessonWhiteboard: () => <div>Whiteboard content</div> }));

vi.mock('react-native', () => vi.importActual('react-native-web'));
vi.mock('react-native-safe-area-context', async () => {
  const { View } = await vi.importActual<typeof import('react-native')>('react-native-web');
  return { SafeAreaView: View };
});
vi.mock('expo-router', () => ({
  useRouter: () => ({ push: vi.fn(), navigate: vi.fn() }),
  useFocusEffect: (effect: Parameters<typeof useEffect>[0]) => useEffect(effect, [effect]),
}));


beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

function activeLessonGet(lessonId: string | null, studentHasAccount = true) {
  return vi.fn(async (path: string) => path.startsWith('/api/lessons/current')
    ? { lesson: lessonId ? { lessonId, studentHasAccount } : null }
    : []);
}

function renderScreen(get: ApiClient['get'], put: ApiClient['put'] = vi.fn()) {
  const api = { get, put } as unknown as ApiClient;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><ApiProvider client={api}><TutorLiveLessonScreen /></ApiProvider></QueryClientProvider>);
}

async function findEnabledEndLessonButton() {
  await waitFor(() => {
    const button = screen.getByRole('button', { name: 'End lesson' });
    expect(button.getAttribute('aria-disabled')).not.toBe('true');
  });
  return screen.getByRole('button', { name: 'End lesson' });
}

it('shows the active lesson room, with an enabled end lesson button, when a lesson is in progress', async () => {
  const get = activeLessonGet('lesson-1');
  renderScreen(get as ApiClient['get']);
  await screen.findByText('ACTIVE');
  expect(screen.queryByText('No upcoming lessons.')).toBeNull();
  await findEnabledEndLessonButton();
});

it('keeps showing the next-lessons list when no lesson is active', async () => {
  const get = activeLessonGet(null);
  renderScreen(get as ApiClient['get']);
  await screen.findByText('No upcoming lessons.');
  expect(screen.queryByText('ACTIVE')).toBeNull();
});

it('ends the lesson and returns to the next-lessons list when End lesson is pressed', async () => {
  let lessonEnded = false;
  const get = vi.fn(async (path: string) => path.startsWith('/api/lessons/current')
    ? { lesson: lessonEnded ? null : { lessonId: 'lesson-1' } }
    : []);
  const put = vi.fn().mockImplementation(async () => { lessonEnded = true; });
  renderScreen(get as ApiClient['get'], put);
  await screen.findByText('ACTIVE');
  fireEvent.click(await findEnabledEndLessonButton());
  await waitFor(() => expect(put).toHaveBeenCalledWith(
    '/api/tutors/me/lessons/lesson-1/status', { status: 'Completed' },
  ));
  await screen.findByText('No upcoming lessons.');
});

it('reports an error and keeps the active lesson room when ending the lesson fails', async () => {
  const get = activeLessonGet('lesson-1');
  const put = vi.fn().mockRejectedValue(new ApiError(409, 'Lessons.CannotBeFinalized', { detail: 'The lesson cannot be finalized.' }));
  renderScreen(get as ApiClient['get'], put);
  await screen.findByText('ACTIVE');
  fireEvent.click(await findEnabledEndLessonButton());
  await screen.findByText('The lesson cannot be finalized.');
  expect(screen.getByText('ACTIVE')).toBeTruthy();
});

it('hides online tools and opens materials for a student without an account', async () => {
  renderScreen(activeLessonGet('manual-lesson', false) as ApiClient['get']);
  await screen.findByText('ACTIVE');
  expect(screen.queryByRole('button', { name: 'Video' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Whiteboard' })).toBeNull();
  expect(screen.queryByText('Video call')).toBeNull();
  expect(screen.queryByText('Whiteboard content')).toBeNull();
  expect(screen.getByText('Lesson materials upload')).toBeTruthy();
  await findEnabledEndLessonButton();
});

it('keeps video and whiteboard available for a student with an account', async () => {
  renderScreen(activeLessonGet('account-lesson', true) as ApiClient['get']);
  await screen.findByRole('button', { name: 'Video' });
  fireEvent.click(screen.getByRole('button', { name: 'Whiteboard' }));
  expect(screen.getByText('Whiteboard content')).toBeTruthy();
});

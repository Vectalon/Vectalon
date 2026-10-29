import { act, renderHook } from '@testing-library/react-native';
import { useNotifications } from '../hooks/useNotifications';
import { notificationsApi, type AppNotification } from '../services/NotificationsApi';

const notification = (id: string): AppNotification => ({
  id, title: id, body: id, read: false, createdAt: '2026-10-29T00:00:00Z',
});

afterEach(() => jest.restoreAllMocks());

it('keeps displayed notifications during and after a failed refresh, then recovers', async () => {
  const first = [notification('first_notification_control')];
  const second = [notification('second_notification_control')];
  const list = jest.spyOn(notificationsApi, 'list').mockResolvedValueOnce(first);
  const { result } = await renderHook(() => useNotifications());
  expect(result.current).toMatchObject({ loading: false, error: null, notifications: first });

  let reject!: (reason: unknown) => void;
  list.mockReturnValueOnce(new Promise<AppNotification[]>((_, no) => { reject = no; }));
  let failed!: Promise<void>;
  await act(async () => { failed = result.current.refresh(); });
  expect(result.current.loading).toBe(true);
  expect(result.current.notifications).toEqual(first);
  await act(async () => { reject('temporary_network_failure_control'); await failed; });
  expect(result.current.loading).toBe(false);
  expect(result.current.error?.message).toBe('temporary_network_failure_control');
  expect(result.current.notifications).toEqual(first);

  list.mockResolvedValueOnce(second);
  await act(async () => { await result.current.refresh(); });
  expect(result.current).toMatchObject({ loading: false, error: null, notifications: second });
});

it('leaves an empty list after an initial load failure', async () => {
  jest.spyOn(notificationsApi, 'list').mockRejectedValueOnce(new Error('initial_failure_control'));
  const { result } = await renderHook(() => useNotifications());
  expect(result.current.loading).toBe(false);
  expect(result.current.error?.message).toBe('initial_failure_control');
  expect(result.current.notifications).toEqual([]);
});

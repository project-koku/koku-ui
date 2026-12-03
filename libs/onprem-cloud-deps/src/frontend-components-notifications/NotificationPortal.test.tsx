import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import { useAddNotification } from './hooks';
import NotificationsProvider from './NotificationsProvider';
import { createStore } from './state';

const AddButton: React.FC<{ title?: string; description?: string; autoDismiss?: boolean }> = ({
  title = 'Unable to enable exchange rate',
  description = 'Failed to enable exchange rate',
  autoDismiss = false,
}) => {
  const addNotification = useAddNotification();
  return (
    <button
      type="button"
      onClick={() =>
        addNotification({
          title,
          description,
          variant: 'danger',
          dismissable: true,
          autoDismiss,
        })
      }
    >
      notify
    </button>
  );
};

describe('NotificationPortal', () => {
  test('renders a toast alert when a notification is added', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const store = createStore();

    render(
      <NotificationsProvider store={store}>
        <AddButton />
      </NotificationsProvider>
    );

    await user.click(screen.getByRole('button', { name: 'notify' }));

    expect(await screen.findByText('Unable to enable exchange rate')).toBeInTheDocument();
    expect(screen.getByText('Failed to enable exchange rate')).toBeInTheDocument();
  });

  test('dismisses a notification from the close button', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const store = createStore();

    render(
      <NotificationsProvider store={store}>
        <AddButton />
      </NotificationsProvider>
    );

    await user.click(screen.getByRole('button', { name: 'notify' }));
    expect(await screen.findByText('Unable to enable exchange rate')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'close-notification' }));

    await waitFor(() => {
      expect(screen.queryByText('Unable to enable exchange rate')).not.toBeInTheDocument();
    });
  });

  test('auto-dismisses when autoDismiss is true', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const store = createStore();

    render(
      <NotificationsProvider store={store}>
        <AddButton autoDismiss title="Saved" description="Changes applied" />
      </NotificationsProvider>
    );

    await user.click(screen.getByRole('button', { name: 'notify' }));
    expect(await screen.findByText('Saved')).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(8000);
    });

    await waitFor(() => {
      expect(screen.queryByText('Saved')).not.toBeInTheDocument();
    });
  });

  test('renders notifications already present in the store', async () => {
    const store = createStore();
    store.addNotification({
      id: 'preloaded',
      title: 'Already queued',
      description: 'Added before mount',
      variant: 'info',
      dismissable: true,
      autoDismiss: false,
    });

    render(
      <NotificationsProvider store={store}>
        <span>mounted</span>
      </NotificationsProvider>
    );

    expect(await screen.findByText('Already queued')).toBeInTheDocument();
    expect(screen.getByText('Added before mount')).toBeInTheDocument();
  });

  test('dismisses a notification with an empty-string id', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const store = createStore();
    store.addNotification({
      id: '',
      title: 'Empty id toast',
      description: 'Should still dismiss',
      variant: 'warning',
      dismissable: true,
      autoDismiss: false,
    });

    render(
      <NotificationsProvider store={store}>
        <span>mounted</span>
      </NotificationsProvider>
    );

    expect(await screen.findByText('Empty id toast')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'close-notification' }));

    await waitFor(() => {
      expect(screen.queryByText('Empty id toast')).not.toBeInTheDocument();
    });
  });
});

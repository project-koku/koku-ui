import { createContext } from 'react';

import type { NotificationStore } from './state';

export type NotificationContextValue = NotificationStore;

export const NotificationContext = createContext<NotificationContextValue>({
  addNotification: () => {},
  clearNotifications: () => {},
  removeNotification: () => {},
  subscribe: () => () => {},
  getNotifications: () => [],
});

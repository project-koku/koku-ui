import React, { useMemo } from 'react';

import NotificationPortal from './NotificationPortal';
import { NotificationContext } from './NotificationsContext';
import { createStore, type NotificationStore } from './state';

export { NotificationContext } from './NotificationsContext';
export type { NotificationContextValue } from './NotificationsContext';

interface NotificationsProviderProps {
  store?: NotificationStore;
}

const NotificationsProvider: React.FC<React.PropsWithChildren<NotificationsProviderProps>> = ({ children, store }) => {
  const value = useMemo(() => store ?? createStore(), [store]);

  return (
    <NotificationContext.Provider value={value}>
      <NotificationPortal />
      {children}
    </NotificationContext.Provider>
  );
};

export default NotificationsProvider;

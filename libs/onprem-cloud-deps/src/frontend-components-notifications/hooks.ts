import { useContext, useEffect, useReducer } from 'react';

import { NotificationContext } from './NotificationsContext';

export const useNotifications = () => {
  const { addNotification, removeNotification, clearNotifications, subscribe, getNotifications } =
    useContext(NotificationContext);
  const [notifications, dispatch] = useReducer(
    () => [...getNotifications()],
    [] as ReturnType<typeof getNotifications>
  );

  useEffect(() => {
    const unsubscribe = subscribe(dispatch);
    dispatch();
    return () => {
      unsubscribe();
    };
  }, [subscribe]);

  return {
    addNotification,
    removeNotification,
    clearNotifications,
    notifications,
  };
};

export const useAddNotification = () => {
  const { addNotification } = useNotifications();
  return addNotification;
};

export const useClearNotifications = () => {
  const { clearNotifications } = useNotifications();
  return clearNotifications;
};

export const useRemoveNotification = () => {
  const { removeNotification } = useNotifications();
  return removeNotification;
};

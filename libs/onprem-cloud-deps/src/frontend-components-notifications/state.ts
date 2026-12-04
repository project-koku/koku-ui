export type NotificationConfig = Record<string, unknown> & {
  id?: string;
  autoDismiss?: boolean;
  dismissable?: boolean;
  title?: unknown;
  description?: unknown;
  variant?: string;
};

export interface NotificationStore {
  addNotification: (config: NotificationConfig) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
  subscribe: (callback: () => void) => () => void;
  getNotifications: () => NotificationConfig[];
}

const createId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `notification-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export const createStore = (): NotificationStore => {
  const notifications: NotificationConfig[] = [];
  const subscriptions = new Map<string, () => void>();

  const notify = () => {
    subscriptions.forEach(callback => callback());
  };

  const wrapNotify = <Args extends unknown[]>(fn: (...args: Args) => void) => {
    return (...args: Args) => {
      fn(...args);
      notify();
    };
  };

  const addNotification = (config: NotificationConfig) => {
    notifications.push({
      ...config,
      id: config.id ?? createId(),
    });
  };

  const removeNotification = (id: string) => {
    const index = notifications.findIndex(notification => notification.id === id);
    if (index !== -1) {
      notifications.splice(index, 1);
    }
  };

  const clearNotifications = () => {
    notifications.length = 0;
  };

  const subscribe = (callback: () => void) => {
    const id = createId();
    subscriptions.set(id, callback);
    return () => {
      subscriptions.delete(id);
    };
  };

  return {
    addNotification: wrapNotify(addNotification),
    removeNotification: wrapNotify(removeNotification),
    clearNotifications: wrapNotify(clearNotifications),
    subscribe,
    getNotifications: () => notifications,
  };
};

import './notificationPortal.css';

import type { AlertProps } from '@patternfly/react-core';
import { Alert, AlertActionCloseButton, AlertGroup } from '@patternfly/react-core';
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useNotifications } from './hooks';
import type { NotificationConfig } from './state';

const DEFAULT_DISMISS_DELAY = 8000;

interface NotificationItemProps {
  notification: NotificationConfig;
  onDismiss: (id: string) => void;
}

const NotificationItem: React.FC<NotificationItemProps> = ({ notification, onDismiss }) => {
  const {
    id,
    title,
    description,
    variant = 'custom',
    dismissable = true,
    autoDismiss = true,
    dismissDelay = DEFAULT_DISMISS_DELAY,
  } = notification;
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  const handleDismiss = () => {
    if (id != null) {
      onDismiss(String(id));
    }
  };

  useEffect(() => {
    if (autoDismiss) {
      timeoutRef.current = setTimeout(handleDismiss, Number(dismissDelay) || DEFAULT_DISMISS_DELAY);
    }
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const clearDismissTimeout = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  };

  const setDismissTimeout = () => {
    if (autoDismiss) {
      timeoutRef.current = setTimeout(handleDismiss, Number(dismissDelay) || DEFAULT_DISMISS_DELAY);
    }
  };

  return (
    <Alert
      className="notification-item"
      id={id ? String(id) : undefined}
      isLiveRegion
      title={title as AlertProps['title']}
      variant={variant as AlertProps['variant']}
      actionClose={
        dismissable ? (
          <AlertActionCloseButton aria-label="close-notification" variant="plain" onClick={handleDismiss} />
        ) : undefined
      }
      onMouseEnter={clearDismissTimeout}
      onMouseLeave={setDismissTimeout}
    >
      {description as React.ReactNode}
    </Alert>
  );
};

const NotificationPortal: React.FC = () => {
  const { notifications, removeNotification } = useNotifications();

  if (notifications.length === 0 || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="notifications-portal">
      <AlertGroup isLiveRegion isToast>
        {notifications.map(notification => (
          <NotificationItem key={String(notification.id)} notification={notification} onDismiss={removeNotification} />
        ))}
      </AlertGroup>
    </div>,
    document.body
  );
};

export default NotificationPortal;

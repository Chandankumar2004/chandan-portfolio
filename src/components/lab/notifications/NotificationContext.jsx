import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  MAX_NOTIFICATIONS,
  NOTIFICATION_TYPE,
} from "./notificationTypes.js";

const NotificationContext = createContext(null);

let nextId = 1;
const generateId = () => `lab-notify-${nextId++}-${Date.now()}`;

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);
  const timersRef = useRef({});

  const add = useCallback(
    ({ type, title, body, action, duration, permanent, dismissible = true }) => {
      const id = generateId();
      const entry = {
        id,
        type,
        title,
        body: body || "",
        action: action || null,
        duration: permanent ? null : duration,
        permanent: permanent || false,
        dismissible,
      };

      setNotifications((prev) => {
        const next = [entry, ...prev];
        if (next.length > MAX_NOTIFICATIONS) {
          return next.slice(0, MAX_NOTIFICATIONS);
        }
        return next;
      });

      if (entry.duration) {
        timersRef.current[id] = setTimeout(() => {
          remove(id);
        }, entry.duration);
      }

      return id;
    },
    []
  );

  const remove = useCallback((id) => {
    if (timersRef.current[id]) {
      clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const success = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.SUCCESS, title, body, ...opts }),
    [add]
  );

  const error = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.ERROR, title, body, ...opts }),
    [add]
  );

  const warning = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.WARNING, title, body, ...opts }),
    [add]
  );

  const info = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.INFO, title, body, ...opts }),
    [add]
  );

  const loading = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.LOADING, title, body, permanent: true, ...opts }),
    [add]
  );

  const progress = useCallback(
    (title, body, opts = {}) =>
      add({ type: NOTIFICATION_TYPE.PROGRESS, title, body, permanent: true, ...opts }),
    [add]
  );

  const clear = useCallback(() => {
    Object.values(timersRef.current).forEach((t) => clearTimeout(t));
    timersRef.current = {};
    setNotifications([]);
  }, []);

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => clearTimeout(t));
      timersRef.current = {};
    };
  }, []);

  const value = {
    notifications,
    add,
    remove,
    success,
    error,
    warning,
    info,
    loading,
    progress,
    clear,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return ctx;
};

export default NotificationContext;

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  getNotificationDuration,
  MAX_NOTIFICATIONS,
  normalizeNotificationType,
  NOTIFICATION_TYPE,
} from "./notificationTypes.js";

const NotificationContext = createContext(null);

let nextId = 1;
const generateId = () => `lab-notify-${nextId++}-${Date.now()}`;
const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const isPersistentType = (type) => type === NOTIFICATION_TYPE.LOADING || type === NOTIFICATION_TYPE.PROGRESS;

const createEntry = (input = {}, current = null) => {
  input = input && typeof input === "object" ? input : {};
  const hasType = hasOwn(input, "type");
  const type = normalizeNotificationType(hasType ? input.type : current?.type);
  const typeChanged = Boolean(current && hasType && type !== current.type);
  const permanent = hasOwn(input, "permanent")
    ? Boolean(input.permanent)
    : typeChanged
      ? isPersistentType(type)
      : current?.permanent ?? isPersistentType(type);
  const requestedDuration = hasOwn(input, "duration")
    ? input.duration
    : typeChanged
      ? getNotificationDuration(type)
      : current?.duration ?? getNotificationDuration(type);
  const numericDuration = Number(requestedDuration);

  return {
    id: current?.id || input.id || generateId(),
    type,
    title: hasOwn(input, "title") ? input.title : current?.title ?? "Notification",
    body: hasOwn(input, "body") ? input.body ?? "" : current?.body ?? "",
    action: hasOwn(input, "action") ? input.action || null : current?.action ?? null,
    duration: permanent ? null : Number.isFinite(numericDuration) && numericDuration > 0
      ? numericDuration
      : getNotificationDuration(type),
    permanent,
    dismissible: hasOwn(input, "dismissible") ? Boolean(input.dismissible) : current?.dismissible ?? true,
  };
};

export const NotificationProvider = ({ children }) => {
  const [notifications, setNotifications] = useState([]);
  const notificationsRef = useRef([]);
  const timersRef = useRef({});

  const clearTimer = useCallback((id) => {
    if (!timersRef.current[id]) return;
    clearTimeout(timersRef.current[id]);
    delete timersRef.current[id];
  }, []);

  const remove = useCallback((id) => {
    clearTimer(id);
    const next = notificationsRef.current.filter((notification) => notification.id !== id);
    notificationsRef.current = next;
    setNotifications(next);
  }, [clearTimer]);

  const scheduleRemoval = useCallback((entry) => {
    clearTimer(entry.id);
    if (!entry.duration || entry.permanent) return;
    timersRef.current[entry.id] = setTimeout(() => remove(entry.id), entry.duration);
  }, [clearTimer, remove]);

  const add = useCallback((input = {}) => {
    const candidate = createEntry(input);
    const duplicate = notificationsRef.current.find((notification) =>
      notification.type === candidate.type
      && notification.title === candidate.title
      && notification.body === candidate.body
    );
    const entry = duplicate ? createEntry(input, duplicate) : candidate;
    const next = [entry, ...notificationsRef.current.filter((notification) => notification.id !== entry.id)]
      .slice(0, MAX_NOTIFICATIONS);
    const nextIds = new Set(next.map((notification) => notification.id));
    notificationsRef.current.forEach((notification) => {
      if (!nextIds.has(notification.id)) clearTimer(notification.id);
    });
    notificationsRef.current = next;
    setNotifications(next);
    scheduleRemoval(entry);
    return entry.id;
  }, [clearTimer, scheduleRemoval]);

  const update = useCallback((id, patch = {}) => {
    const current = notificationsRef.current.find((notification) => notification.id === id);
    if (!current) return null;
    const entry = createEntry(patch, current);
    const next = notificationsRef.current.map((notification) => notification.id === id ? entry : notification);
    notificationsRef.current = next;
    setNotifications(next);
    scheduleRemoval(entry);
    return id;
  }, [scheduleRemoval]);

  const success = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.SUCCESS, title, body }),
    [add]
  );

  const error = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.ERROR, title, body }),
    [add]
  );

  const warning = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.WARNING, title, body }),
    [add]
  );

  const info = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.INFO, title, body }),
    [add]
  );

  const loading = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.LOADING, title, body, permanent: true }),
    [add]
  );

  const progress = useCallback(
    (title, body, opts = {}) =>
      add({ ...opts, type: NOTIFICATION_TYPE.PROGRESS, title, body, permanent: true }),
    [add]
  );

  const clear = useCallback(() => {
    Object.values(timersRef.current).forEach((t) => clearTimeout(t));
    timersRef.current = {};
    notificationsRef.current = [];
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
    update,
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

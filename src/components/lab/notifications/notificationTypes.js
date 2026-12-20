export const NOTIFICATION_TYPE = {
  SUCCESS: "success",
  ERROR: "error",
  WARNING: "warning",
  INFO: "info",
  LOADING: "loading",
  PROGRESS: "progress",
};

const VALID_NOTIFICATION_TYPES = new Set(Object.values(NOTIFICATION_TYPE));

export const normalizeNotificationType = (type) => {
  if (typeof type !== "string") return NOTIFICATION_TYPE.INFO;
  const normalized = type.trim().toLowerCase();
  return VALID_NOTIFICATION_TYPES.has(normalized) ? normalized : NOTIFICATION_TYPE.INFO;
};

export const NOTIFICATION_DURATION = {
  SUCCESS: 4000,
  ERROR: 8000,
  WARNING: 8000,
  INFO: 6000,
};

export const MAX_NOTIFICATIONS = 5;

export const PLACEMENT = {
  DESKTOP: "top-right",
  MOBILE: "top-center",
};

export const STATUS_ICONS = {
  SUCCESS: "check-circle",
  ERROR: "circle-exclamation",
  WARNING: "triangle-exclamation",
  INFO: "circle-info",
  LOADING: "circle-notch",
  PROGRESS: "circle-notch",
};

export const STATUS_COLORS = {
  [NOTIFICATION_TYPE.SUCCESS]: {
    bg: "bg-emerald-500/10",
    border: "border-emerald-400/20",
    iconBg: "bg-emerald-400/15",
    iconText: "text-emerald-300",
    titleText: "text-emerald-200",
    messageText: "text-emerald-100/80",
  },
  [NOTIFICATION_TYPE.ERROR]: {
    bg: "bg-red-500/10",
    border: "border-red-400/20",
    iconBg: "bg-red-400/15",
    iconText: "text-red-300",
    titleText: "text-red-200",
    messageText: "text-red-100/80",
  },
  [NOTIFICATION_TYPE.WARNING]: {
    bg: "bg-amber-500/10",
    border: "border-amber-400/20",
    iconBg: "bg-amber-400/15",
    iconText: "text-amber-300",
    titleText: "text-amber-200",
    messageText: "text-amber-100/80",
  },
  [NOTIFICATION_TYPE.INFO]: {
    bg: "bg-blue-500/10",
    border: "border-blue-400/20",
    iconBg: "bg-blue-400/15",
    iconText: "text-blue-300",
    titleText: "text-blue-200",
    messageText: "text-blue-100/80",
  },
  [NOTIFICATION_TYPE.LOADING]: {
    bg: "bg-violet-500/10",
    border: "border-violet-400/20",
    iconBg: "bg-violet-400/15",
    iconText: "text-violet-300",
    titleText: "text-violet-200",
    messageText: "text-violet-100/80",
  },
  [NOTIFICATION_TYPE.PROGRESS]: {
    bg: "bg-cyan-500/10",
    border: "border-cyan-400/20",
    iconBg: "bg-cyan-400/15",
    iconText: "text-cyan-300",
    titleText: "text-cyan-200",
    messageText: "text-cyan-100/80",
  },
};

export const DEFAULT_NOTIFICATION_STYLE = STATUS_COLORS[NOTIFICATION_TYPE.INFO];

export const getNotificationStyle = (type, styles = STATUS_COLORS) =>
  styles?.[normalizeNotificationType(type)] || DEFAULT_NOTIFICATION_STYLE;

export const getNotificationDuration = (type) => {
  const key = normalizeNotificationType(type).toUpperCase();
  return NOTIFICATION_DURATION[key] || NOTIFICATION_DURATION.INFO;
};

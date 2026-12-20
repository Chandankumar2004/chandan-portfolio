import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  FaCircleCheck,
  FaCircleExclamation,
  FaTriangleExclamation,
  FaCircleInfo,
  FaCircleNotch,
  FaXmark,
} from "react-icons/fa6";

import {
  getNotificationStyle,
  normalizeNotificationType,
  NOTIFICATION_TYPE,
  STATUS_COLORS,
} from "./notificationTypes.js";

const ICON_MAP = {
  [NOTIFICATION_TYPE.SUCCESS]: FaCircleCheck,
  [NOTIFICATION_TYPE.ERROR]: FaCircleExclamation,
  [NOTIFICATION_TYPE.WARNING]: FaTriangleExclamation,
  [NOTIFICATION_TYPE.INFO]: FaCircleInfo,
  [NOTIFICATION_TYPE.LOADING]: FaCircleNotch,
  [NOTIFICATION_TYPE.PROGRESS]: FaCircleNotch,
};

const NotificationItem = ({
  notification,
  onDismiss,
  styleRegistry = STATUS_COLORS,
}) => {
  const safeNotification = notification && typeof notification === "object" ? notification : {};
  const type = normalizeNotificationType(safeNotification.type);
  const {
    title = "Notification",
    body = "",
    action = null,
    permanent = false,
    dismissible = true,
    duration = null,
  } = safeNotification;
  const colors = getNotificationStyle(type, styleRegistry);
  const Icon = ICON_MAP[type] || FaCircleInfo;
  const [isVisible, setIsVisible] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  const handleDismiss = useCallback(() => {
    onDismiss?.(safeNotification.id);
  }, [onDismiss, safeNotification.id]);

  const handleMouseEnter = useCallback(() => setHovered(true), []);
  const handleMouseLeave = useCallback(() => setHovered(false), []);

  const isLoading = type === NOTIFICATION_TYPE.LOADING || type === NOTIFICATION_TYPE.PROGRESS;

  return (
    <motion.div
      initial={{ y: -20, opacity: 0, scale: 0.95 }}
      animate={isVisible ? { y: 0, opacity: 1, scale: 1 } : { y: -20, opacity: 0, scale: 0.95 }}
      exit={{ y: -20, opacity: 0, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 300, damping: 25 }}
      whileHover={{ scale: 1.01 }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`group relative flex w-full max-w-md flex-col gap-2 ${colors.bg} ${colors.border} rounded-3xl p-5 sm:p-6 shadow-2xl shadow-white/10 backdrop-blur-sm ring-1 ring-inset ring-white/5 ${hovered ? "ring-white/10" : ""}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <div className="flex items-start gap-3">
        <div className={`flex shrink-0 items-center justify-center h-9 w-9 rounded-xl ${colors.iconBg} ${colors.iconText}`}>
          <Icon size={18} strokeWidth={isLoading ? 2 : 2.5} />
          {isLoading && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Icon size={18} strokeWidth={2} className="animate-spin" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className={`font-bold ${colors.titleText} sm:text-base`}>{title}</h3>
          {body && (
            <p className={`mt-1 text-sm leading-5 ${colors.messageText}`}>{body}</p>
          )}
        </div>
        {dismissible && !permanent && (
          <button
            type="button"
            onClick={handleDismiss}
            className="shrink-0 rounded-lg p-1.5 text-secondary/60 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-[#0d0a26]"
            aria-label="Dismiss notification"
          >
            <FaXmark size={14} strokeWidth={2} />
          </button>
        )}
      </div>

      {action && !permanent && (
        <button
          type="button"
          onClick={handleDismiss}
          className={`mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold ${colors.titleText} hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-[#0d0a26]`}
        >
          {action}
        </button>
      )}

      {!permanent && !isLoading && duration && (
        <div className="mt-2 h-1 w-full rounded-full bg-white/10 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: "100%" }}
            transition={{ duration: duration / 1000, ease: "linear" }}
            className="h-full bg-white/20"
          />
        </div>
      )}
    </motion.div>
  );
};

export default NotificationItem;

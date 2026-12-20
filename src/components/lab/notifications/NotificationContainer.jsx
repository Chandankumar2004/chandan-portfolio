import { Component, useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";

import { useNotifications } from "./NotificationContext.jsx";
import NotificationItem from "./NotificationItem.jsx";

class NotificationRenderBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error("Creative Lab notification rendering failed", error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="w-full max-w-md rounded-3xl border border-red-400/20 bg-red-500/10 p-5 text-red-100 shadow-2xl" role="alert">
        <p className="font-bold text-red-200">Notification unavailable</p>
        <p className="mt-1 text-sm text-red-100/80">An unexpected notification could not be displayed. The rest of Creative Lab is still available.</p>
        <button
          type="button"
          onClick={() => this.props.onDismiss(this.props.notificationId)}
          className="mt-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-red-100"
        >
          Dismiss
        </button>
      </div>
    );
  }
}

const NotificationContainer = () => {
  const { notifications, remove } = useNotifications();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const handleDismiss = useCallback((id) => {
    remove(id);
  }, [remove]);

  return (
    <AnimatePresence initial={false}>
      {notifications.map((notification, index) => (
        <NotificationRenderBoundary
          key={notification?.id || `invalid-notification-${index}`}
          notificationId={notification?.id}
          onDismiss={handleDismiss}
        >
          <NotificationItem
            notification={notification}
            onDismiss={handleDismiss}
            isMobile={isMobile}
          />
        </NotificationRenderBoundary>
      ))}
    </AnimatePresence>
  );
};

export default NotificationContainer;

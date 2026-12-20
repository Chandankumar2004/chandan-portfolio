import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";

import { useNotifications } from "./NotificationContext.jsx";
import NotificationItem from "./NotificationItem.jsx";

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
      {notifications.map((notification) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          onDismiss={handleDismiss}
          isMobile={isMobile}
        />
      ))}
    </AnimatePresence>
  );
};

export default NotificationContainer;

import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import "../../src/index.css";
import { NotificationProvider, useNotifications } from "../../src/components/lab/notifications/NotificationContext.jsx";
import NotificationItem from "../../src/components/lab/notifications/NotificationItem.jsx";
import NotificationSystem from "../../src/components/lab/notifications/NotificationSystem.jsx";

const Harness = () => {
  const notifications = useNotifications();
  const [showMissingStyle, setShowMissingStyle] = useState(false);

  useEffect(() => {
    window.notificationTestApi = {
      ...notifications,
      renderMissingStyle: () => setShowMissingStyle(true),
      snapshot: () => notifications.notifications,
    };
    window.notificationTestReady = true;
  }, [notifications]);

  return (
    <>
      <div data-testid="harness-alive">Notification harness ready</div>
      {showMissingStyle && (
        <NotificationItem
          notification={{ id: "missing-style", type: "success", title: "Missing style fallback", body: "Safe default style" }}
          onDismiss={() => setShowMissingStyle(false)}
          styleRegistry={{}}
        />
      )}
      <NotificationSystem />
    </>
  );
};

createRoot(document.getElementById("root")).render(
  <NotificationProvider>
    <Harness />
  </NotificationProvider>
);

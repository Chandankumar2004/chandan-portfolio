import { Outlet } from "react-router-dom";

import { NotificationProvider } from "./notifications/NotificationContext.jsx";
import NotificationSystem from "./notifications/NotificationSystem.jsx";

const LabLayout = () => {
  return (
    <NotificationProvider>
      <Outlet />
      <NotificationSystem />
    </NotificationProvider>
  );
};

export default LabLayout;

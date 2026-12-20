import { useState, useEffect } from "react";
import NotificationContainer from "./NotificationContainer.jsx";

const NotificationSystem = () => {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return (
    <div className="fixed z-50 top-5 pointer-events-none">
      {isMobile ? (
        <div className="w-full px-4 flex justify-center">
          <div className="flex flex-col gap-3 w-full max-w-xs pointer-events-auto">
            <NotificationContainer />
          </div>
        </div>
      ) : (
        <div className="w-full px-6 pr-6 flex flex-col gap-3 items-end pointer-events-auto">
          <NotificationContainer />
        </div>
      )}
    </div>
  );
};

export default NotificationSystem;

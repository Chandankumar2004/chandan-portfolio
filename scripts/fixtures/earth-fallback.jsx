import React from "react";
import { createRoot } from "react-dom/client";
import EarthCanvas from "/src/components/canvas/Earth.jsx";
import "/src/index.css";

createRoot(document.querySelector("#root")).render(<EarthCanvas />);

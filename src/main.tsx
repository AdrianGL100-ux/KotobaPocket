import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { StudyProvider } from "./data";
import Gate from "./components/Gate";
import "@fontsource/zen-maru-gothic/latin-500.css";
import "@fontsource/zen-maru-gothic/latin-700.css";
import "@fontsource/zen-maru-gothic/latin-900.css";
import "./styles.css";

// Auto-update: when a new version is pushed, the service worker swaps it in.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Gate>
      <StudyProvider>
        <App />
      </StudyProvider>
    </Gate>
  </StrictMode>,
);

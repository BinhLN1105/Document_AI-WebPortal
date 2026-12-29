import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "@/index.css";
import App from "@/App";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/lib/i18n";
import { MotionProvider } from "@/lib/motion";
import { ThemeProvider } from "@/lib/theme";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <MotionProvider>
          <TooltipProvider delayDuration={400}>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </TooltipProvider>
        </MotionProvider>
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>
);

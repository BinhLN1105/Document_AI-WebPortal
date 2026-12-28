import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "codedoc_portal_theme";

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode, event?: ReactMouseEvent<HTMLElement>) => void;
  toggleTheme: (event?: ReactMouseEvent<HTMLElement>) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "light";
}

function applyThemeToDom(mode: ThemeMode): void {
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark");
  root.style.colorScheme = mode;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = useCallback(
    (next: ThemeMode, event?: ReactMouseEvent<HTMLElement>) => {
      if (next === theme) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // Smooth GPU-composited radial ripple reveal from the toggle button
      if (typeof document.startViewTransition === "function" && !prefersReducedMotion) {
        let x = window.innerWidth - 56;
        let y = 28;
        if (event?.currentTarget) {
          const rect = event.currentTarget.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top + rect.height / 2;
        } else if (event && (event.clientX || event.clientY)) {
          x = event.clientX;
          y = event.clientY;
        }

        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y)
        );

        const transition = document.startViewTransition(() => {
          flushSync(() => {
            setThemeState(next);
          });
          applyThemeToDom(next);
        });

        void transition.ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 520,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        });
        return;
      }

      // Graceful fallback transition for browsers without View Transitions API
      if (!prefersReducedMotion) {
        document.documentElement.classList.add("theme-transitioning");
        window.setTimeout(() => {
          document.documentElement.classList.remove("theme-transitioning");
        }, 320);
      }
      setThemeState(next);
      applyThemeToDom(next);
    },
    [theme]
  );

  const toggleTheme = useCallback(
    (event?: ReactMouseEvent<HTMLElement>) => {
      setTheme(theme === "dark" ? "light" : "dark", event);
    },
    [theme, setTheme]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === "dark",
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}

import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useLanguage } from "../lib/i18n";
import { useTheme } from "../lib/theme";

interface ThemeToggleProps {
  compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();
  const { pick } = useLanguage();

  const label = isDark
    ? pick("Switch to light mode", "Chuyển sang giao diện sáng")
    : pick("Switch to dark mode", "Chuyển sang giao diện tối");

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e)}
      title={label}
      aria-label={label}
      aria-pressed={isDark}
      className={`group relative inline-flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-white/[0.12] dark:bg-[#161B26] dark:text-slate-300 dark:hover:border-white/[0.22] dark:hover:bg-[#1E2534] dark:hover:text-white ${
        compact ? "h-8 w-8" : "h-8 gap-1.5 px-2.5 text-xs font-medium"
      }`}
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {isDark ? (
            <motion.span
              key="sun"
              initial={{ rotate: -80, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: 80, scale: 0.5, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 22 }}
              className="flex items-center justify-center text-amber-300"
            >
              <Sun className="h-4 w-4" />
            </motion.span>
          ) : (
            <motion.span
              key="moon"
              initial={{ rotate: 80, scale: 0.5, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              exit={{ rotate: -80, scale: 0.5, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 22 }}
              className="flex items-center justify-center text-indigo-600"
            >
              <Moon className="h-4 w-4" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {!compact && (
        <span className="hidden sm:inline">
          {isDark ? pick("Dark", "Tối") : pick("Light", "Sáng")}
        </span>
      )}
    </button>
  );
}

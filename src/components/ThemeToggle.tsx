import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { IconButton } from "@/components/portal-kit";

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();
  const { pick } = useLanguage();
  return (
    <IconButton
      label={
        isDark
          ? pick("Switch to light mode", "Chuyển sang giao diện sáng")
          : pick("Switch to dark mode", "Chuyển sang giao diện tối")
      }
      icon={isDark ? Sun : Moon}
      onClick={toggleTheme}
    />
  );
}

import { useLanguage, type Language } from "../lib/i18n";

interface LanguageSwitcherProps {
  variant?: "auto" | "dark" | "light";
}

export function LanguageSwitcher({ variant = "auto" }: LanguageSwitcherProps) {
  const { lang, setLang } = useLanguage();

  const options: Array<{ id: Language; label: string }> = [
    { id: "en", label: "EN" },
    { id: "vi", label: "VI" },
  ];

  const containerClass =
    variant === "dark"
      ? "border border-white/[0.12] bg-[#161A23]/90"
      : variant === "light"
        ? "border border-slate-200 bg-slate-100/90"
        : "border border-slate-200 bg-slate-100/90 dark:border-white/[0.12] dark:bg-[#161B26]";

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center rounded-lg p-0.5 text-xs font-semibold ${containerClass}`}
    >
      {options.map((opt) => {
        const active = lang === opt.id;
        const btnClass = active
          ? variant === "dark"
            ? "bg-white text-[#0F1117]"
            : variant === "light"
              ? "bg-white text-slate-900 shadow-2xs"
              : "bg-white text-slate-900 shadow-2xs dark:bg-white/[0.14] dark:text-white"
          : variant === "dark"
            ? "text-slate-400 hover:text-white"
            : variant === "light"
              ? "text-slate-500 hover:text-slate-900"
              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white";

        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setLang(opt.id)}
            aria-pressed={active}
            className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors duration-150 ${btnClass}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

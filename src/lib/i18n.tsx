import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Language = "en" | "vi";

const STORAGE_KEY = "codedoc_portal_lang";

interface LanguageContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  dateLocale: string;
  pick: <T = string>(en: T, vi: T) => T;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): Language {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch {
    // ignore storage access errors
  }
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLanguage);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage access errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === "en"
        ? "CodeDoc | Code Documentation API & Developer Console"
        : "CodeDoc | Nền tảng API Tài liệu Mã nguồn & Developer Console";
  }, [lang]);

  const pick = useCallback(<T = string>(en: T, vi: T): T => (lang === "en" ? en : vi), [lang]);
  const dateLocale = lang === "en" ? "en-US" : "vi-VN";

  return (
    <LanguageContext.Provider value={{ lang, setLang, dateLocale, pick }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}

import React, { createContext, useContext, useEffect, useState } from "react";
import en, { Translations } from "../i18n/en";
import es from "../i18n/es";

export type Lang = "en" | "es";

const translations: Record<Lang, Translations> = { en, es };

interface LanguageContextValue {
  lang: Lang;
  setLang: (l: Lang, persist?: boolean) => void;
  t: Translations;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const stored = (localStorage.getItem("lang") ?? "en") as Lang;
  const [lang, setLangState] = useState<Lang>(stored === "es" ? "es" : "en");

  const setLang = (l: Lang, persist = true) => {
    if (persist) localStorage.setItem("lang", l);
    setLangState(l);
  };

  // Tells screen readers, translators and hyphenation which language this is
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t: translations[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used inside LanguageProvider");
  return ctx;
}

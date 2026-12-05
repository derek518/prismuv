'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type PrismLang = 'en' | 'zh';

interface I18nContextValue {
  lang: PrismLang;
  setLang: (lang: PrismLang) => void;
  toggleLang: () => void;
  tr: (en: string, zh: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  tr: (en) => en,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<PrismLang>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('prismuv_lang');
      if (saved === 'zh' || saved === 'en') {
        setLangState(saved);
        document.documentElement.setAttribute('lang', saved === 'zh' ? 'zh-CN' : 'en');
      }
    } catch {}
  }, []);

  const setLang = useCallback((next: PrismLang) => {
    setLangState(next);
    try {
      localStorage.setItem('prismuv_lang', next);
      document.documentElement.setAttribute('lang', next === 'zh' ? 'zh-CN' : 'en');
    } catch {}
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'zh' : 'en');
  }, [lang, setLang]);

  const tr = useCallback((en: string, zh: string) => (lang === 'zh' ? zh : en), [lang]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, tr }),
    [lang, setLang, toggleLang, tr]
  );

  return (
    <I18nContext.Provider value={value}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

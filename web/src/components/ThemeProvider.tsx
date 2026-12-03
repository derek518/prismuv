'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type PrismTheme = 'daylight' | 'darkroom';

interface ThemeCtx {
  theme: PrismTheme;
  toggleTheme: () => void;
  setTheme: (theme: PrismTheme) => void;
}

const ThemeContext = createContext<ThemeCtx>({
  theme: 'darkroom',
  toggleTheme: () => {},
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<PrismTheme>('darkroom');

  useEffect(() => {
    try {
      const current = document.documentElement.getAttribute('data-theme');
      if (current === 'daylight') {
        setThemeState('daylight');
      } else {
        setThemeState('darkroom');
      }
    } catch {}
  }, []);

  const setTheme = (next: PrismTheme) => {
    setThemeState(next);
    try {
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('prismuv_theme', next);
    } catch {}
  };

  const toggleTheme = () => setTheme(theme === 'daylight' ? 'darkroom' : 'daylight');

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

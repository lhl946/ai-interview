import React, { createContext, useContext, useEffect } from 'react';

interface ThemeContextValue {
  mode: 'light';
}

const ThemeContext = createContext<ThemeContextValue>({ mode: 'light' });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Design System spec: fixed light mode, always clear any dark class on root element
    document.documentElement.classList.remove('dark');
  }, []);

  return <ThemeContext.Provider value={{ mode: 'light' }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

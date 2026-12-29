"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type PaperScheme = 'light' | 'dark';

interface PaperThemeContextValue {
  scheme: PaperScheme;
  setScheme: (next: PaperScheme) => void;
  toggleScheme: () => void;
}

const PaperThemeContext = createContext<PaperThemeContextValue>({
  scheme: 'light',
  setScheme: () => {},
  toggleScheme: () => {},
});

const STORAGE_KEY = 'color-scheme';

function applySchemeToDom(next: PaperScheme, persist: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');

  root.dataset.theme = next;
  root.classList.toggle('dark', next === 'dark');

  if (persist) {
    const sysDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const sys: PaperScheme = sysDark ? 'dark' : 'light';
    try {
      if (next === sys) {
        localStorage.removeItem(STORAGE_KEY);
        if (meta) meta.content = 'light dark';
      } else {
        localStorage.setItem(STORAGE_KEY, next);
        if (meta) meta.content = next;
      }
    } catch {
      if (meta) meta.content = next;
    }
  } else if (meta) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      meta.content = saved === 'light' || saved === 'dark' ? saved : 'light dark';
    } catch {
      meta.content = next;
    }
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [scheme, setSchemeState] = useState<PaperScheme>('light');

  useEffect(() => {
    const readEffective = (): PaperScheme => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
      } catch {
        // ignore storage errors
      }
      if (document.documentElement.dataset.theme === 'dark') return 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    };

    const initial = readEffective();
    setSchemeState(initial);
    applySchemeToDom(initial, false);

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') return;
      } catch {
        // ignore
      }
      const next: PaperScheme = mq?.matches ? 'dark' : 'light';
      setSchemeState(next);
      applySchemeToDom(next, false);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      const next: PaperScheme =
        e.newValue === 'dark' || e.newValue === 'light'
          ? e.newValue
          : mq?.matches
            ? 'dark'
            : 'light';
      setSchemeState(next);
      applySchemeToDom(next, false);
    };

    mq?.addEventListener?.('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      mq?.removeEventListener?.('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setScheme = useCallback((next: PaperScheme) => {
    setSchemeState(next);
    applySchemeToDom(next, true);
  }, []);

  const toggleScheme = useCallback(() => {
    setSchemeState((prev) => {
      const next: PaperScheme = prev === 'dark' ? 'light' : 'dark';
      applySchemeToDom(next, true);
      return next;
    });
  }, []);

  return (
    <PaperThemeContext.Provider value={{ scheme, setScheme, toggleScheme }}>
      {children}
    </PaperThemeContext.Provider>
  );
}

export function usePaperTheme() {
  return useContext(PaperThemeContext);
}

/**
 * DevEx LanguageContext — grid `tm()` + `exfin-language` ile ana I18nProvider senkron.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  GRID_TM_BY_LANG,
  GRID_TM_STORAGE_KEY,
  isGridTmLanguage,
  readStoredGridLanguage,
  resolveGridTmLanguage,
  tmLookup,
  type GridTmLanguage,
} from '../i18n/grid-tm';

export type { GridTmLanguage as DevExLanguage };

interface LanguageContextType {
  language: string;
  setLanguage: (lang: string) => void;
  t: Record<string, unknown>;
  translations: Record<string, Record<string, unknown>>;
  tm: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function writeStoredLanguage(lang: GridTmLanguage): void {
  try {
    localStorage.setItem(GRID_TM_STORAGE_KEY, lang);
  } catch {
    /* ignore quota / private mode */
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<GridTmLanguage>(() => readStoredGridLanguage('tr'));

  const setLanguage = useCallback((lang: string) => {
    if (!isGridTmLanguage(lang)) return;
    setLanguageState(lang);
    writeStoredLanguage(lang);
  }, []);

  // Mount: localStorage ile hizala (I18nProvider aynı key’i kullanır)
  useEffect(() => {
    const stored = readStoredGridLanguage(language);
    if (stored !== language) setLanguageState(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, []);

  // Cross-tab: I18nProvider / başka sekme `exfin-language` yazınca
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== GRID_TM_STORAGE_KEY || e.newValue == null) return;
      const next = resolveGridTmLanguage(e.newValue);
      setLanguageState((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Aynı sekme: I18nProvider `document.documentElement.lang` + localStorage günceller;
  // storage event aynı sekmede tetiklenmez → lang attr + focus/visibility ile hizala
  useEffect(() => {
    const syncFromSources = () => {
      // I18nProvider setLanguage → localStorage + document.lang; storage event aynı sekmede yok
      const next = readStoredGridLanguage();
      setLanguageState((prev) => (prev === next ? prev : next));
    };
    const mo = new MutationObserver(syncFromSources);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    window.addEventListener('focus', syncFromSources);
    document.addEventListener('visibilitychange', syncFromSources);
    return () => {
      mo.disconnect();
      window.removeEventListener('focus', syncFromSources);
      document.removeEventListener('visibilitychange', syncFromSources);
    };
  }, []);

  const value = useMemo<LanguageContextType>(
    () => ({
      language,
      setLanguage,
      t: {},
      translations: Object.fromEntries(
        (Object.keys(GRID_TM_BY_LANG) as GridTmLanguage[]).map((code) => [code, {}]),
      ),
      tm: (key: string) => tmLookup(language, key),
    }),
    [language, setLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    const lang = readStoredGridLanguage('tr');
    return {
      language: lang,
      setLanguage: () => undefined,
      t: {},
      translations: Object.fromEntries(
        (Object.keys(GRID_TM_BY_LANG) as GridTmLanguage[]).map((code) => [code, {}]),
      ),
      tm: (key: string) => tmLookup(lang, key),
    } satisfies LanguageContextType;
  }
  return ctx;
}

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import trTranslations from './locales/tr.json';
import enTranslations from './locales/en.json';
import arTranslations from './locales/ar.json';
import kuSoraniTranslations from './locales/ku-sorani.json';
import * as catalog from './catalog';

export type Language = 'tr' | 'en' | 'ar' | 'ku-sorani';

type TParams = Record<string, string | number>;

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  /** Anahtar yoksa key string döner */
  t: (key: string, params?: TParams) => string;
  /** Anahtar yoksa fallback (TR kaynak metin) döner — rapor/kart/sheet için */
  tf: (key: string, fallback: string, params?: TParams) => string;
  dir: 'ltr' | 'rtl';
  catalog: typeof catalog;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const translations: Record<string, any> = {
  tr: trTranslations,
  en: enTranslations,
  ar: arTranslations,
  'ku-sorani': kuSoraniTranslations,
};

function resolveKey(lang: Language, key: string): string | undefined {
  const keys = key.split('.');
  let value: any = translations[lang];
  for (const k of keys) {
    if (value && typeof value === 'object') {
      value = value[k];
    } else {
      return undefined;
    }
  }
  return typeof value === 'string' ? value : undefined;
}

function applyParams(value: string, params?: TParams): string {
  if (!params) return value;
  let out = value;
  Object.keys(params).forEach((param) => {
    out = out.replace(`{{${param}}}`, String(params[param]));
  });
  return out;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('tr');

  const dir = language === 'ar' || language === 'ku-sorani' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [language, dir]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('exfin-language', lang);
  }, []);

  const t = useCallback(
    (key: string, params?: TParams): string => {
      const value =
        resolveKey(language, key) ??
        resolveKey('tr', key) ??
        resolveKey('en', key);
      if (value == null) return key;
      return applyParams(value, params);
    },
    [language],
  );

  const tf = useCallback(
    (key: string, fallback: string, params?: TParams): string => {
      const value = resolveKey(language, key) ?? resolveKey('tr', key);
      if (value == null) return applyParams(fallback, params);
      return applyParams(value, params);
    },
    [language],
  );

  useEffect(() => {
    const savedLang = localStorage.getItem('exfin-language') as Language;
    if (savedLang && translations[savedLang]) {
      setLanguageState(savedLang);
    }
  }, []);

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, tf, dir, catalog }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
}

export { catalog };

export const languageMetadata = {
  tr: {
    name: 'Türkçe',
    flag: '🇹🇷',
    nativeName: 'Türkçe',
    dir: 'ltr' as const,
  },
  en: {
    name: 'English',
    flag: '🇬🇧',
    nativeName: 'English',
    dir: 'ltr' as const,
  },
  ar: {
    name: 'Arabic',
    flag: '🇸🇦',
    nativeName: 'العربية',
    dir: 'rtl' as const,
  },
  'ku-sorani': {
    name: 'Sorani',
    flag: '🌍',
    nativeName: 'سۆرانی',
    dir: 'rtl' as const,
  },
};

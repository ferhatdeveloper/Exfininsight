import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import trTranslations from './locales/tr.json';
import enTranslations from './locales/en.json';
import arTranslations from './locales/ar.json';

export type Language = 'tr' | 'en' | 'ar' | 'ku-sorani';

interface I18nContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, params?: Record<string, any>) => string;
  dir: 'ltr' | 'rtl';
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const translations: Record<string, any> = {
  tr: trTranslations,
  en: enTranslations,
  ar: arTranslations,
  'ku-sorani': arTranslations, // Sorani için Arapça'yı base alıyoruz
};

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('tr');

  // RTL diller için direction
  const dir = language === 'ar' || language === 'ku-sorani' ? 'rtl' : 'ltr';

  useEffect(() => {
    // HTML dir attribute'unu güncelle
    document.documentElement.dir = dir;
    document.documentElement.lang = language;
  }, [language, dir]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('exfin-language', lang);
  };

  const t = (key: string, params?: Record<string, any>): string => {
    const keys = key.split('.');
    let value: any = translations[language];

    for (const k of keys) {
      if (value && typeof value === 'object') {
        value = value[k];
      } else {
        return key; // Key bulunamazsa key'i döndür
      }
    }

    if (typeof value !== 'string') {
      return key;
    }

    // Parametreleri değiştir
    if (params) {
      Object.keys(params).forEach(param => {
        value = value.replace(`{{${param}}}`, params[param]);
      });
    }

    return value;
  };

  useEffect(() => {
    // LocalStorage'dan dil tercihini yükle
    const savedLang = localStorage.getItem('exfin-language') as Language;
    if (savedLang && translations[savedLang]) {
      setLanguageState(savedLang);
    }
  }, []);

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, dir }}>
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

// Language metadata
export const languageMetadata = {
  tr: {
    name: 'Türkçe',
    flag: '🇹🇷',
    nativeName: 'Türkçe',
    dir: 'ltr'
  },
  en: {
    name: 'English',
    flag: '🇬🇧',
    nativeName: 'English',
    dir: 'ltr'
  },
  ar: {
    name: 'Arabic',
    flag: '🇸🇦',
    nativeName: 'العربية',
    dir: 'rtl'
  },
  'ku-sorani': {
    name: 'Sorani',
    flag: '🌍',
    nativeName: 'سۆرانی',
    dir: 'rtl'
  }
};

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import trTranslations from './locales/tr.json';
import enTranslations from './locales/en.json';
import arTranslations from './locales/ar.json';
import kuSoraniTranslations from './locales/ku-sorani.json';

// Initialize i18next
i18n
  .use(initReactI18next)
  .init({
    resources: {
      tr: { 
        translation: trTranslations 
      },
      en: { 
        translation: enTranslations 
      },
      ar: { 
        translation: arTranslations 
      },
      'ku-sorani': {
        translation: kuSoraniTranslations
      },
    },
    lng: localStorage.getItem('exfin-language') || 'tr', // Load from localStorage or default to Turkish
    fallbackLng: 'en',
    debug: false, // Set to true for debugging
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false, // Disable suspense for Make compatibility
    },
  });

export default i18n;
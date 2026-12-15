import type {
  PreferenceFontFamily,
  PreferenceFontSize,
  PreferenceTheme,
  UserPreferences,
} from '../types/erp';
import { setActiveFormattingConfig } from './format';

export function resolveEffectiveTheme(
  theme: PreferenceTheme,
  prefersDarkMedia?: boolean
): 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  if (typeof prefersDarkMedia === 'boolean') {
    return prefersDarkMedia ? 'dark' : 'light';
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function getFontFamilyStack(fontFamily: PreferenceFontFamily): string {
  switch (fontFamily) {
    case 'Inter':
      return '"Inter", system-ui, -apple-system, sans-serif';
    case 'Roboto':
      return '"Roboto", system-ui, -apple-system, sans-serif';
    case 'Poppins':
      return '"Poppins", system-ui, -apple-system, sans-serif';
    case 'Arial':
      return 'Arial, Helvetica, sans-serif';
    case 'System Default':
    default:
      return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  }
}

export function getFontSizePx(fontSize: PreferenceFontSize): string {
  switch (fontSize) {
    case 'small':
      return '13px';
    case 'large':
      return '16px';
    case 'normal':
    default:
      return '14px';
  }
}

export function applyPreferencesToDocument(
  prefs: UserPreferences,
  prefersDarkMedia?: boolean
): 'light' | 'dark' {
  const resolvedTheme = resolveEffectiveTheme(prefs.theme, prefersDarkMedia);
  const language = prefs.language === 'en' ? 'en' : 'id';
  const numberFormat =
    prefs.numberFormat === 'en-US' || prefs.numberFormat === 'space' ? prefs.numberFormat : 'id-ID';
  const dateFormat =
    prefs.dateFormat === 'YYYY-MM-DD' || prefs.dateFormat === 'DD MMM YYYY'
      ? prefs.dateFormat
      : 'DD/MM/YYYY';

  setActiveFormattingConfig({
    language,
    numberFormat,
    dateFormat,
  });

  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.lang = language;
    root.setAttribute('data-theme', prefs.theme);
    root.setAttribute('data-resolved-theme', resolvedTheme);
    root.setAttribute('data-font-family', prefs.fontFamily);
    root.setAttribute('data-font-size', prefs.fontSize);
    root.setAttribute('data-table-density', prefs.tableDensity);
    root.setAttribute('data-language', language);
    root.setAttribute('data-number-format', numberFormat);
    root.setAttribute('data-date-format', dateFormat);
    root.style.setProperty('--font-sans', getFontFamilyStack(prefs.fontFamily));
    root.style.setProperty('--font-display', getFontFamilyStack(prefs.fontFamily));
    root.style.fontSize = getFontSizePx(prefs.fontSize);
    root.style.colorScheme = resolvedTheme;
  }
  return resolvedTheme;
}

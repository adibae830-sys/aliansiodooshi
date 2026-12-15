import { eq } from 'drizzle-orm';
import { rawDb } from './index.ts';
import { invalidateUserPreferencesCache, userPreferencesCache } from './cache.ts';
import { userPreferences } from './schema.ts';
import type { CompanyAccessInfo } from './companies.ts';
import type { PublicDbUser } from './users.ts';

export const VALID_PREF_THEMES = ['light', 'dark', 'system'] as const;
export type PreferenceTheme = (typeof VALID_PREF_THEMES)[number];

export const VALID_PREF_FONT_FAMILIES = [
  'Inter',
  'Roboto',
  'Poppins',
  'Arial',
  'System Default',
] as const;
export type PreferenceFontFamily = (typeof VALID_PREF_FONT_FAMILIES)[number];

export const VALID_PREF_FONT_SIZES = ['small', 'normal', 'large'] as const;
export type PreferenceFontSize = (typeof VALID_PREF_FONT_SIZES)[number];

export const VALID_PREF_TABLE_DENSITIES = ['compact', 'comfortable'] as const;
export type PreferenceTableDensity = (typeof VALID_PREF_TABLE_DENSITIES)[number];

export const VALID_PREF_LANGUAGES = ['id', 'en'] as const;
export type PreferenceLanguage = (typeof VALID_PREF_LANGUAGES)[number];

export const VALID_PREF_NUMBER_FORMATS = ['id-ID', 'en-US', 'space'] as const;
export type PreferenceNumberFormat = (typeof VALID_PREF_NUMBER_FORMATS)[number];

export const VALID_PREF_DATE_FORMATS = ['DD/MM/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'] as const;
export type PreferenceDateFormat = (typeof VALID_PREF_DATE_FORMATS)[number];

export const VALID_PREF_LANDING_PAGES = [
  'home',
  'dashboard',
  'sales',
  'invoicing',
  'purchase',
  'inventory',
  'manufacturing',
  'quality',
  'shopfloor',
  'contacts',
  'settings',
] as const;
export type PreferenceLandingPage = (typeof VALID_PREF_LANDING_PAGES)[number];

export interface UserPreferencesRecord {
  userId: number;
  theme: PreferenceTheme;
  fontFamily: PreferenceFontFamily;
  fontSize: PreferenceFontSize;
  defaultLandingPage: PreferenceLandingPage;
  tableDensity: PreferenceTableDensity;
  language: PreferenceLanguage;
  numberFormat: PreferenceNumberFormat;
  dateFormat: PreferenceDateFormat;
  updatedAt?: string | null;
}

export const DEFAULT_USER_PREFERENCES: Omit<UserPreferencesRecord, 'userId'> = {
  theme: 'light',
  fontFamily: 'Inter',
  fontSize: 'normal',
  defaultLandingPage: 'home',
  tableDensity: 'compact',
  language: 'id',
  numberFormat: 'id-ID',
  dateFormat: 'DD/MM/YYYY',
  updatedAt: null,
};

const TRADING_DISALLOWED_LANDING_PAGES = new Set<string>([
  'manufacturing',
  'quality',
  'shopfloor',
]);

function normalizePreferenceRow(
  userId: number,
  row?: Partial<typeof userPreferences.$inferSelect> | null
): UserPreferencesRecord {
  const theme = VALID_PREF_THEMES.includes(row?.theme as PreferenceTheme)
    ? (row!.theme as PreferenceTheme)
    : DEFAULT_USER_PREFERENCES.theme;

  const fontFamily = VALID_PREF_FONT_FAMILIES.includes(row?.fontFamily as PreferenceFontFamily)
    ? (row!.fontFamily as PreferenceFontFamily)
    : DEFAULT_USER_PREFERENCES.fontFamily;

  const fontSize = VALID_PREF_FONT_SIZES.includes(row?.fontSize as PreferenceFontSize)
    ? (row!.fontSize as PreferenceFontSize)
    : DEFAULT_USER_PREFERENCES.fontSize;

  const defaultLandingPage = VALID_PREF_LANDING_PAGES.includes(
    row?.defaultLandingPage as PreferenceLandingPage
  )
    ? (row!.defaultLandingPage as PreferenceLandingPage)
    : DEFAULT_USER_PREFERENCES.defaultLandingPage;

  const tableDensity = VALID_PREF_TABLE_DENSITIES.includes(
    row?.tableDensity as PreferenceTableDensity
  )
    ? (row!.tableDensity as PreferenceTableDensity)
    : DEFAULT_USER_PREFERENCES.tableDensity;

  const language = VALID_PREF_LANGUAGES.includes(row?.language as PreferenceLanguage)
    ? (row!.language as PreferenceLanguage)
    : DEFAULT_USER_PREFERENCES.language;

  const numberFormat = VALID_PREF_NUMBER_FORMATS.includes(
    row?.numberFormat as PreferenceNumberFormat
  )
    ? (row!.numberFormat as PreferenceNumberFormat)
    : DEFAULT_USER_PREFERENCES.numberFormat;

  const dateFormat = VALID_PREF_DATE_FORMATS.includes(row?.dateFormat as PreferenceDateFormat)
    ? (row!.dateFormat as PreferenceDateFormat)
    : DEFAULT_USER_PREFERENCES.dateFormat;

  return {
    userId,
    theme,
    fontFamily,
    fontSize,
    defaultLandingPage,
    tableDensity,
    language,
    numberFormat,
    dateFormat,
    updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
  };
}

export function isLandingPageAllowedForUser(
  landingPage: string,
  user: Pick<PublicDbUser, 'role' | 'approvalStatus' | 'allowedModules'>,
  companies: CompanyAccessInfo[],
  activeCompany?: CompanyAccessInfo | null
): boolean {
  if (!VALID_PREF_LANDING_PAGES.includes(landingPage as PreferenceLandingPage)) {
    return false;
  }
  if (user.approvalStatus !== 'approved') return false;
  if (landingPage === 'home' || landingPage === 'settings' || landingPage === 'dashboard') {
    return true;
  }

  const candidateCompanies =
    companies.length > 0 ? companies : activeCompany ? [activeCompany] : [];

  if (candidateCompanies.length === 0) {
    if (user.role === 'admin') return true;
    return (user.allowedModules || []).includes(landingPage);
  }

  return candidateCompanies.some((c) => {
    if (c.companyRole === 'trading' && TRADING_DISALLOWED_LANDING_PAGES.has(landingPage)) {
      return false;
    }
    if (user.role === 'admin' || c.role === 'admin') return true;
    return (c.allowedModules || []).includes(landingPage);
  });
}

export class PreferenceValidationError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function handlePreferenceWriteError(err: unknown): never {
  const errObj = err as { code?: string; cause?: { code?: string } };
  const pgCode = errObj?.code || errObj?.cause?.code;
  if (pgCode === '42P01') {
    throw new PreferenceValidationError(
      'PREFERENCES_TABLE_MISSING',
      503,
      'Tabel user_preferences belum tersedia di database. Jalankan migrasi 012_phase2_user_preferences.sql terlebih dahulu.'
    );
  }
  if (pgCode === '42703') {
    throw new PreferenceValidationError(
      'PREFERENCES_PHASE3_COLUMNS_MISSING',
      503,
      'Kolom Phase 3 (language, number_format, date_format) pada user_preferences belum tersedia. Jalankan migrasi 013_phase3_localization_preferences.sql.'
    );
  }
  throw err;
}

export async function getUserPreferences(userId: number): Promise<UserPreferencesRecord> {
  const cacheKey = String(userId);
  const cached = userPreferencesCache.get(cacheKey) as UserPreferencesRecord | undefined;
  if (cached) {
    return { ...cached };
  }

  try {
    const [existing] = await rawDb
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    if (existing) {
      const normalized = normalizePreferenceRow(userId, existing);
      userPreferencesCache.set(cacheKey, normalized, 30000);
      return { ...normalized };
    }

    await rawDb
      .insert(userPreferences)
      .values({
        userId,
        theme: DEFAULT_USER_PREFERENCES.theme,
        fontFamily: DEFAULT_USER_PREFERENCES.fontFamily,
        fontSize: DEFAULT_USER_PREFERENCES.fontSize,
        defaultLandingPage: DEFAULT_USER_PREFERENCES.defaultLandingPage,
        tableDensity: DEFAULT_USER_PREFERENCES.tableDensity,
        language: DEFAULT_USER_PREFERENCES.language,
        numberFormat: DEFAULT_USER_PREFERENCES.numberFormat,
        dateFormat: DEFAULT_USER_PREFERENCES.dateFormat,
      })
      .onConflictDoNothing();

    const [created] = await rawDb
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const normalized = normalizePreferenceRow(userId, created ?? null);
    userPreferencesCache.set(cacheKey, normalized, 30000);
    return { ...normalized };
  } catch (err: unknown) {
    const errObj = err as { code?: string; cause?: { code?: string } };
    const pgCode = errObj?.code || errObj?.cause?.code;
    if (pgCode === '42P01' || pgCode === '42703') {
      return { userId, ...DEFAULT_USER_PREFERENCES };
    }
    throw err;
  }
}

export async function upsertUserPreferences(
  userId: number,
  input: Record<string, unknown>,
  accessCtx?: {
    user: Pick<PublicDbUser, 'role' | 'approvalStatus' | 'allowedModules'>;
    companies: CompanyAccessInfo[];
    activeCompany?: CompanyAccessInfo | null;
  }
): Promise<UserPreferencesRecord> {
  const current = await getUserPreferences(userId);

  let nextTheme = current.theme;
  if (input.theme !== undefined) {
    if (
      typeof input.theme !== 'string' ||
      !VALID_PREF_THEMES.includes(input.theme as PreferenceTheme)
    ) {
      throw new PreferenceValidationError(
        'INVALID_THEME',
        400,
        'Pilihan tema tidak valid. Pilih Light, Dark, atau System Default.'
      );
    }
    nextTheme = input.theme as PreferenceTheme;
  }

  let nextFontFamily = current.fontFamily;
  if (input.fontFamily !== undefined) {
    if (
      typeof input.fontFamily !== 'string' ||
      !VALID_PREF_FONT_FAMILIES.includes(input.fontFamily as PreferenceFontFamily)
    ) {
      throw new PreferenceValidationError(
        'INVALID_FONT_FAMILY',
        400,
        'Pilihan jenis font tidak valid.'
      );
    }
    nextFontFamily = input.fontFamily as PreferenceFontFamily;
  }

  let nextFontSize = current.fontSize;
  if (input.fontSize !== undefined) {
    if (
      typeof input.fontSize !== 'string' ||
      !VALID_PREF_FONT_SIZES.includes(input.fontSize as PreferenceFontSize)
    ) {
      throw new PreferenceValidationError(
        'INVALID_FONT_SIZE',
        400,
        'Pilihan ukuran font tidak valid (small, normal, atau large).'
      );
    }
    nextFontSize = input.fontSize as PreferenceFontSize;
  }

  let nextDefaultLandingPage = current.defaultLandingPage;
  if (input.defaultLandingPage !== undefined) {
    if (
      typeof input.defaultLandingPage !== 'string' ||
      !VALID_PREF_LANDING_PAGES.includes(input.defaultLandingPage as PreferenceLandingPage)
    ) {
      throw new PreferenceValidationError(
        'INVALID_LANDING_PAGE',
        400,
        'Pilihan halaman awal (Default Landing Page) tidak valid.'
      );
    }
    if (
      accessCtx &&
      !isLandingPageAllowedForUser(
        input.defaultLandingPage,
        accessCtx.user,
        accessCtx.companies,
        accessCtx.activeCompany
      )
    ) {
      throw new PreferenceValidationError(
        'LANDING_PAGE_FORBIDDEN',
        403,
        'Halaman awal yang dipilih tidak tersedia atau tidak memiliki hak akses pada perusahaan Anda.'
      );
    }
    nextDefaultLandingPage = input.defaultLandingPage as PreferenceLandingPage;
  }

  // Legacy sidebarMode / sidebar_mode / sidebarCollapsed fields in input are intentionally ignored
  let nextTableDensity = current.tableDensity;
  if (input.tableDensity !== undefined) {
    if (
      typeof input.tableDensity !== 'string' ||
      !VALID_PREF_TABLE_DENSITIES.includes(input.tableDensity as PreferenceTableDensity)
    ) {
      throw new PreferenceValidationError(
        'INVALID_TABLE_DENSITY',
        400,
        'Pilihan kepadatan tampilan tabel tidak valid (compact atau comfortable).'
      );
    }
    nextTableDensity = input.tableDensity as PreferenceTableDensity;
  }

  let nextLanguage = current.language;
  if (input.language !== undefined) {
    if (
      typeof input.language !== 'string' ||
      !VALID_PREF_LANGUAGES.includes(input.language as PreferenceLanguage)
    ) {
      throw new PreferenceValidationError(
        'INVALID_LANGUAGE',
        400,
        'Pilihan bahasa tidak valid. Pilih Bahasa Indonesia (id) atau English (en).'
      );
    }
    nextLanguage = input.language as PreferenceLanguage;
  }

  let nextNumberFormat = current.numberFormat;
  const rawNumberFormat =
    input.numberFormat !== undefined ? input.numberFormat : input.number_format;
  if (rawNumberFormat !== undefined) {
    if (
      typeof rawNumberFormat !== 'string' ||
      !VALID_PREF_NUMBER_FORMATS.includes(rawNumberFormat as PreferenceNumberFormat)
    ) {
      throw new PreferenceValidationError(
        'INVALID_NUMBER_FORMAT',
        400,
        'Pilihan format angka tidak valid (id-ID, en-US, atau space).'
      );
    }
    nextNumberFormat = rawNumberFormat as PreferenceNumberFormat;
  }

  let nextDateFormat = current.dateFormat;
  const rawDateFormat = input.dateFormat !== undefined ? input.dateFormat : input.date_format;
  if (rawDateFormat !== undefined) {
    if (
      typeof rawDateFormat !== 'string' ||
      !VALID_PREF_DATE_FORMATS.includes(rawDateFormat as PreferenceDateFormat)
    ) {
      throw new PreferenceValidationError(
        'INVALID_DATE_FORMAT',
        400,
        'Pilihan format tanggal tidak valid (DD/MM/YYYY, YYYY-MM-DD, atau DD MMM YYYY).'
      );
    }
    nextDateFormat = rawDateFormat as PreferenceDateFormat;
  }

  const now = new Date();
  try {
    await rawDb
      .insert(userPreferences)
      .values({
        userId,
        theme: nextTheme,
        fontFamily: nextFontFamily,
        fontSize: nextFontSize,
        defaultLandingPage: nextDefaultLandingPage,
        tableDensity: nextTableDensity,
        language: nextLanguage,
        numberFormat: nextNumberFormat,
        dateFormat: nextDateFormat,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          theme: nextTheme,
          fontFamily: nextFontFamily,
          fontSize: nextFontSize,
          defaultLandingPage: nextDefaultLandingPage,
          tableDensity: nextTableDensity,
          language: nextLanguage,
          numberFormat: nextNumberFormat,
          dateFormat: nextDateFormat,
          updatedAt: now,
        },
      });

    invalidateUserPreferencesCache(userId);

    const [saved] = await rawDb
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const normalized = normalizePreferenceRow(userId, saved ?? null);
    userPreferencesCache.set(String(userId), normalized, 30000);
    return { ...normalized };
  } catch (err) {
    handlePreferenceWriteError(err);
  }
}

export async function resetUserPreferences(userId: number): Promise<UserPreferencesRecord> {
  const now = new Date();
  try {
    await rawDb
      .insert(userPreferences)
      .values({
        userId,
        theme: DEFAULT_USER_PREFERENCES.theme,
        fontFamily: DEFAULT_USER_PREFERENCES.fontFamily,
        fontSize: DEFAULT_USER_PREFERENCES.fontSize,
        defaultLandingPage: DEFAULT_USER_PREFERENCES.defaultLandingPage,
        tableDensity: DEFAULT_USER_PREFERENCES.tableDensity,
        language: DEFAULT_USER_PREFERENCES.language,
        numberFormat: DEFAULT_USER_PREFERENCES.numberFormat,
        dateFormat: DEFAULT_USER_PREFERENCES.dateFormat,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          theme: DEFAULT_USER_PREFERENCES.theme,
          fontFamily: DEFAULT_USER_PREFERENCES.fontFamily,
          fontSize: DEFAULT_USER_PREFERENCES.fontSize,
          defaultLandingPage: DEFAULT_USER_PREFERENCES.defaultLandingPage,
          tableDensity: DEFAULT_USER_PREFERENCES.tableDensity,
          language: DEFAULT_USER_PREFERENCES.language,
          numberFormat: DEFAULT_USER_PREFERENCES.numberFormat,
          dateFormat: DEFAULT_USER_PREFERENCES.dateFormat,
          updatedAt: now,
        },
      });

    invalidateUserPreferencesCache(userId);

    const [saved] = await rawDb
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);

    const normalized = normalizePreferenceRow(userId, saved ?? null);
    userPreferencesCache.set(String(userId), normalized, 30000);
    return { ...normalized };
  } catch (err) {
    handlePreferenceWriteError(err);
  }
}

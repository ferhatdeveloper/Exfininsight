import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { exfinApi, type Company, type Period } from '@/lib/exfin-api';

const FIRM_KEY = 'exfin_firm_no';
const PERIOD_KEY = 'exfin_period';
const COMPANY_JSON_KEY = 'exfin_selected_company';
const PERIOD_JSON_KEY = 'exfin_selected_period';
const DATE_FROM_KEY = 'exfin_date_from';
const DATE_TO_KEY = 'exfin_date_to';
export const FIRM_PERIOD_EVENT = 'exfin:firm-period-changed';

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Dönem tarihleri yoksa makul varsayılan aralık (son 2 yıl → bugün) */
export function defaultDateRange(period?: Period | null): { dateFrom: string; dateTo: string } {
  const end = new Date();
  const start = new Date();
  start.setFullYear(end.getFullYear() - 2);
  start.setMonth(0, 1);

  const fromPeriodStart = period?.start_date?.slice(0, 10);
  const fromPeriodEnd = period?.end_date?.slice(0, 10);
  if (fromPeriodStart || fromPeriodEnd) {
    return {
      dateFrom: fromPeriodStart || isoDate(start),
      dateTo: fromPeriodEnd || isoDate(end),
    };
  }

  // Dönem adından yıl yakala (örn. "2025")
  const yearMatch = period?.name?.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const y = Number(yearMatch[1]);
    return { dateFrom: `${y}-01-01`, dateTo: `${y}-12-31` };
  }

  return { dateFrom: isoDate(start), dateTo: isoDate(end) };
}

function readStoredDate(key: string): string | null {
  if (typeof window === 'undefined') return null;
  const v = localStorage.getItem(key);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** API yavaş/timeout olsa bile UI açılsın — uzak LOGO firmaları ile uyumlu seed */
const SEED_COMPANIES: Company[] = [
  {
    id: 1,
    logo_nr: 1,
    code: '001',
    name: 'MARJAN XOMAN',
    is_active: true,
    is_default: true,
  },
  {
    id: 2,
    logo_nr: 2,
    code: '002',
    name: 'MARJAN XOMAN - 2025',
    is_active: true,
    is_default: false,
  },
  {
    id: 3,
    logo_nr: 999,
    code: '999',
    name: 'TEST FIRMA',
    is_active: true,
    is_default: false,
  },
];

function readStoredFirm(): string {
  if (typeof window === 'undefined') return '001';
  return localStorage.getItem(FIRM_KEY) || '001';
}

function readStoredPeriod(): string {
  if (typeof window === 'undefined') return '01';
  return localStorage.getItem(PERIOD_KEY) || '01';
}

function readStoredCompany(): Company | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(COMPANY_JSON_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.id && parsed?.code) return parsed as Company;
  } catch {
    /* ignore */
  }
  return null;
}

function syntheticPeriod(company: Company, code = '01'): Period {
  const nr = Number(code) || 1;
  return {
    id: company.id * 100 + nr,
    company_id: company.id,
    logo_period_nr: nr,
    code: String(nr).padStart(2, '0'),
    name: `Dönem ${String(nr).padStart(2, '0')}`,
    is_active: true,
    is_default: true,
  };
}

function persistSelection(
  company: Company | null,
  period: Period | null,
  dates?: { dateFrom: string; dateTo: string }
) {
  if (typeof window === 'undefined') return;
  const firmNo = company?.code || String(company?.logo_nr ?? '').padStart(3, '0') || '001';
  const periodCode = period?.code || String(period?.logo_period_nr ?? '').padStart(2, '0') || '01';
  localStorage.setItem(FIRM_KEY, firmNo);
  localStorage.setItem(PERIOD_KEY, periodCode);
  if (company) localStorage.setItem(COMPANY_JSON_KEY, JSON.stringify(company));
  if (period) localStorage.setItem(PERIOD_JSON_KEY, JSON.stringify(period));
  if (dates) {
    localStorage.setItem(DATE_FROM_KEY, dates.dateFrom);
    localStorage.setItem(DATE_TO_KEY, dates.dateTo);
  }
  const dateFrom = dates?.dateFrom || readStoredDate(DATE_FROM_KEY) || '';
  const dateTo = dates?.dateTo || readStoredDate(DATE_TO_KEY) || '';
  window.dispatchEvent(
    new CustomEvent(FIRM_PERIOD_EVENT, {
      detail: { firmNo, periodCode, company, period, dateFrom, dateTo },
    })
  );
}

function pickCompany(list: Company[]): Company {
  const stored = readStoredCompany();
  const storedFirm = readStoredFirm();
  return (
    list.find((c) => c.code === storedFirm) ||
    (stored ? list.find((c) => c.id === stored.id) : undefined) ||
    list.find((c) => c.is_default) ||
    list[0]
  );
}

interface FirmPeriodContextValue {
  companies: Company[];
  periods: Period[];
  company: Company | null;
  period: Period | null;
  firmNo: string;
  periodCode: string;
  /** YYYY-MM-DD — API date_from */
  dateFrom: string;
  /** YYYY-MM-DD — API date_to */
  dateTo: string;
  loading: boolean;
  error: string | null;
  setCompanyById: (id: number) => void;
  setPeriodById: (id: number) => void;
  /**
   * Firma + dönem birlikte seç (nested UI).
   * periodId verilmezse firmanın varsayılan / saklı dönemi kullanılır.
   */
  selectCompanyPeriod: (companyId: number, periodId?: number) => Promise<void>;
  setDateFrom: (value: string) => void;
  setDateTo: (value: string) => void;
  setDateRange: (from: string, to: string) => void;
  /** Dönem tarihleriyle aralığı yeniden doldur (kullanıcı override’ını sıfırlar) */
  applyPeriodDates: () => void;
  refresh: () => Promise<void>;
}

const FirmPeriodContext = createContext<FirmPeriodContextValue | null>(null);

async function fetchCompaniesWithTimeout(ms = 8000): Promise<Company[]> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
  const fetchPromise = exfinApi.getCompanies().then((res) => {
    if (res.success && Array.isArray(res.data) && res.data.length > 0) {
      return res.data;
    }
    return null;
  });
  const result = await Promise.race([fetchPromise, timeout]);
  return result || [];
}

export function FirmPeriodProvider({ children }: { children: ReactNode }) {
  const initialCompany =
    readStoredCompany() ||
    SEED_COMPANIES.find((c) => c.code === readStoredFirm()) ||
    SEED_COMPANIES[0];
  const initialPeriod = syntheticPeriod(initialCompany, readStoredPeriod());
  const initialDates = (() => {
    const storedFrom = readStoredDate(DATE_FROM_KEY);
    const storedTo = readStoredDate(DATE_TO_KEY);
    if (storedFrom && storedTo) return { dateFrom: storedFrom, dateTo: storedTo };
    return defaultDateRange(initialPeriod);
  })();

  const [companies, setCompanies] = useState<Company[]>(SEED_COMPANIES);
  const [periods, setPeriods] = useState<Period[]>([initialPeriod]);
  const [company, setCompany] = useState<Company | null>(initialCompany);
  const [period, setPeriod] = useState<Period | null>(initialPeriod);
  const [dateFrom, setDateFromState] = useState(initialDates.dateFrom);
  const [dateTo, setDateToState] = useState(initialDates.dateTo);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firmNo = company?.code || readStoredFirm();
  const periodCode = period?.code || readStoredPeriod();

  const syncDatesFromPeriod = useCallback((p: Period | null) => {
    const next = defaultDateRange(p);
    setDateFromState(next.dateFrom);
    setDateToState(next.dateTo);
    return next;
  }, []);

  useEffect(() => {
    persistSelection(initialCompany, initialPeriod, initialDates);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadPeriodsFor = useCallback(
    async (selected: Company) => {
      const fallback = [syntheticPeriod(selected, readStoredPeriod())];
      try {
        const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000));
        const fetchPromise = exfinApi.getPeriods(selected.id).then((res) => {
          if (res.success && Array.isArray(res.data) && res.data.length > 0) return res.data;
          return null;
        });
        const list = (await Promise.race([fetchPromise, timeout])) || fallback;
        setPeriods(list);
        const storedPeriod = readStoredPeriod();
        const preferred =
          list.find((p) => p.code === storedPeriod) ||
          list.find((p) => p.is_default) ||
          list[0];
        setPeriod(preferred);
        // Dönemde API tarihleri varsa doldur; yoksa localStorage / mevcut aralığı koru
        const hasApiDates = Boolean(preferred?.start_date || preferred?.end_date);
        if (hasApiDates) {
          const dates = syncDatesFromPeriod(preferred);
          persistSelection(selected, preferred, dates);
        } else {
          const storedFrom = readStoredDate(DATE_FROM_KEY);
          const storedTo = readStoredDate(DATE_TO_KEY);
          const dates =
            storedFrom && storedTo
              ? { dateFrom: storedFrom, dateTo: storedTo }
              : defaultDateRange(preferred);
          setDateFromState(dates.dateFrom);
          setDateToState(dates.dateTo);
          persistSelection(selected, preferred, dates);
        }
      } catch {
        setPeriods(fallback);
        setPeriod(fallback[0]);
        const storedFrom = readStoredDate(DATE_FROM_KEY);
        const storedTo = readStoredDate(DATE_TO_KEY);
        const dates =
          storedFrom && storedTo
            ? { dateFrom: storedFrom, dateTo: storedTo }
            : defaultDateRange(fallback[0]);
        setDateFromState(dates.dateFrom);
        setDateToState(dates.dateTo);
        persistSelection(selected, fallback[0], dates);
      }
    },
    [syncDatesFromPeriod]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCompaniesWithTimeout(8000);
      const finalList = list.length > 0 ? list : SEED_COMPANIES;
      if (list.length === 0) {
        setError('Şirket API yavaş/yanıt yok — bilinen firmalar kullanılıyor');
      }
      setCompanies(finalList);
      const preferred = pickCompany(finalList);
      setCompany(preferred);
      await loadPeriodsFor(preferred);
    } catch (err: any) {
      setError(err?.message || 'Şirketler yüklenemedi');
      setCompanies(SEED_COMPANIES);
      const preferred = pickCompany(SEED_COMPANIES);
      setCompany(preferred);
      await loadPeriodsFor(preferred);
    } finally {
      setLoading(false);
    }
  }, [loadPeriodsFor]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setCompanyById = useCallback(
    (id: number) => {
      const next = companies.find((c) => c.id === id);
      if (!next) return;
      setCompany(next);
      const quick = syntheticPeriod(next, '01');
      setPeriods([quick]);
      setPeriod(quick);
      const dates = syncDatesFromPeriod(quick);
      persistSelection(next, quick, dates);
      void loadPeriodsFor(next);
    },
    [companies, loadPeriodsFor, syncDatesFromPeriod]
  );

  const setPeriodById = useCallback(
    (id: number) => {
      const next = periods.find((p) => p.id === id);
      if (!next || !company) return;
      setPeriod(next);
      const dates = syncDatesFromPeriod(next);
      persistSelection(company, next, dates);
    },
    [periods, company, syncDatesFromPeriod]
  );

  const selectCompanyPeriod = useCallback(
    async (companyId: number, periodId?: number) => {
      const next = companies.find((c) => c.id === companyId);
      if (!next) return;

      setCompany(next);
      const storedPeriod = readStoredPeriod();
      const fallback = [syntheticPeriod(next, storedPeriod)];

      let list: Period[] = fallback;
      try {
        const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000));
        const fetchPromise = exfinApi.getPeriods(next.id).then((res) => {
          if (res.success && Array.isArray(res.data) && res.data.length > 0) return res.data;
          return null;
        });
        list = (await Promise.race([fetchPromise, timeout])) || fallback;
      } catch {
        list = fallback;
      }

      setPeriods(list);
      const preferred =
        (periodId != null ? list.find((p) => p.id === periodId) : undefined) ||
        list.find((p) => p.code === storedPeriod) ||
        list.find((p) => p.is_default) ||
        list[0];
      setPeriod(preferred);
      const dates = syncDatesFromPeriod(preferred);
      persistSelection(next, preferred, dates);
    },
    [companies, syncDatesFromPeriod]
  );

  const setDateFrom = useCallback(
    (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
      setDateFromState(value);
      persistSelection(company, period, { dateFrom: value, dateTo });
    },
    [company, period, dateTo]
  );

  const setDateTo = useCallback(
    (value: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
      setDateToState(value);
      persistSelection(company, period, { dateFrom, dateTo: value });
    },
    [company, period, dateFrom]
  );

  const setDateRange = useCallback(
    (from: string, to: string) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return;
      setDateFromState(from);
      setDateToState(to);
      persistSelection(company, period, { dateFrom: from, dateTo: to });
    },
    [company, period]
  );

  const applyPeriodDates = useCallback(() => {
    const dates = syncDatesFromPeriod(period);
    persistSelection(company, period, dates);
  }, [company, period, syncDatesFromPeriod]);

  const value = useMemo<FirmPeriodContextValue>(
    () => ({
      companies,
      periods,
      company,
      period,
      firmNo,
      periodCode,
      dateFrom,
      dateTo,
      loading,
      error,
      setCompanyById,
      setPeriodById,
      selectCompanyPeriod,
      setDateFrom,
      setDateTo,
      setDateRange,
      applyPeriodDates,
      refresh,
    }),
    [
      companies,
      periods,
      company,
      period,
      firmNo,
      periodCode,
      dateFrom,
      dateTo,
      loading,
      error,
      setCompanyById,
      setPeriodById,
      selectCompanyPeriod,
      setDateFrom,
      setDateTo,
      setDateRange,
      applyPeriodDates,
      refresh,
    ]
  );

  return (
    <FirmPeriodContext.Provider value={value}>{children}</FirmPeriodContext.Provider>
  );
}

export function useFirmPeriod(): FirmPeriodContextValue {
  const ctx = useContext(FirmPeriodContext);
  if (!ctx) {
    throw new Error('useFirmPeriod must be used within FirmPeriodProvider');
  }
  return ctx;
}

export function useFirmPeriodOptional(): FirmPeriodContextValue | null {
  return useContext(FirmPeriodContext);
}

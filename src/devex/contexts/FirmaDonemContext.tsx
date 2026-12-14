/**
 * RetailEX useFirmaDonem uyumlu shim — EXFIN FirmPeriodContext.
 */
import { useMemo } from 'react';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';

export type FirmLike = {
  id?: string | number;
  firm_nr?: string | number;
  logicalref?: number;
  name?: string;
  ana_para_birimi?: string;
  raporlama_para_birimi?: string;
} | null;

export function useFirmaDonem() {
  const fp = useFirmPeriodOptional();
  const selectedFirm = useMemo<FirmLike>(() => {
    if (!fp?.company && !fp?.firmNo) return null;
    return {
      id: fp.company?.id ?? fp.firmNo,
      firm_nr: fp.firmNo,
      logicalref: Number(fp.firmNo) || undefined,
      name: fp.company?.name,
      ana_para_birimi: '',
      raporlama_para_birimi: '',
    };
  }, [fp?.company, fp?.firmNo]);

  return {
    selectedFirm,
    selectedFirma: selectedFirm,
    selectedPeriod: fp?.period
      ? { nr: fp.periodCode, name: fp.period.name }
      : fp?.periodCode
        ? { nr: fp.periodCode, name: fp.periodCode }
        : null,
  };
}

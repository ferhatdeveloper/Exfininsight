import { useCallback, useEffect, useState } from 'react';
import {
  TENANT_COUNTRY_EVENT,
  getTenantCountry,
  setTenantCountry,
  type TenantCountry,
} from '@/lib/tenant-country';

export function useTenantCountry() {
  const [country, setCountryState] = useState<TenantCountry>(() => getTenantCountry());

  useEffect(() => {
    const sync = () => setCountryState(getTenantCountry());
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'exfin-tenant-country') sync();
    };
    window.addEventListener(TENANT_COUNTRY_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(TENANT_COUNTRY_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setCountry = useCallback((next: TenantCountry) => {
    setTenantCountry(next);
    setCountryState(normalizeOrIq(next));
  }, []);

  return { country, setCountry, isTurkey: country === 'TR' };
}

function normalizeOrIq(next: TenantCountry): TenantCountry {
  return next === 'TR' ? 'TR' : 'IQ';
}

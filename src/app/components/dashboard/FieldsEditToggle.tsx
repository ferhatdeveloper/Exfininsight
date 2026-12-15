/**
 * Rapor içinde alan düzenleme anahtarı — tek segment control.
 * Açık: kolon/boyut/ölçü değiştirilebilir · Kapalı: görüntüleme kilitli.
 */

import { Lock, Unlock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';

type Props = {
  active: boolean;
  onChange: (active: boolean) => void;
  className?: string;
  /** Varsayılan: kısa etiketler (Açık/Kapalı) */
  compact?: boolean;
};

export function FieldsEditToggle({
  active,
  onChange,
  className,
  compact = true,
}: Props) {
  const { tf } = useI18n();
  const openLabel = compact
    ? tf('sheets.fieldsEdit.open', 'Açık')
    : tf('sheets.fieldsEdit.openLong', 'Düzenleme açık');
  const closedLabel = compact
    ? tf('sheets.fieldsEdit.closed', 'Kapalı')
    : tf('sheets.fieldsEdit.closedLong', 'Kilitli');

  return (
    <div
      className={cn('inline-flex items-center gap-2', className)}
      role="group"
      aria-label={tf('sheets.fieldsEdit.aria', 'Alan düzenleme')}
    >
      <span className="hidden md:inline text-[11px] font-medium text-slate-500 whitespace-nowrap">
        {tf('sheets.fieldsEdit.label', 'Düzenleme')}
      </span>
      <div className="inline-flex h-8 items-center rounded-sm border border-slate-200 bg-slate-100/90 p-0.5">
        <button
          type="button"
          onClick={() => onChange(true)}
          aria-pressed={active}
          title={tf('sheets.fieldsEdit.titleOpen', 'Alanları düzenle (boyut, ölçü, kolon)')}
          className={cn(
            'inline-flex h-7 items-center justify-center gap-1 sm:gap-1.5 rounded-[2px] px-2 sm:px-2.5 text-[11px] font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40',
            active
              ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
              : 'text-slate-500 hover:text-slate-800',
          )}
        >
          <Unlock className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
          <span className="hidden min-[380px]:inline">{openLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => onChange(false)}
          aria-pressed={!active}
          title={tf('sheets.fieldsEdit.titleClosed', 'Alanları kilitle (yalnızca görüntüle)')}
          className={cn(
            'inline-flex h-7 items-center justify-center gap-1 sm:gap-1.5 rounded-[2px] px-2 sm:px-2.5 text-[11px] font-medium transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40',
            !active
              ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80'
              : 'text-slate-500 hover:text-slate-800',
          )}
        >
          <Lock className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
          <span className="hidden min-[380px]:inline">{closedLabel}</span>
        </button>
      </div>
    </div>
  );
}

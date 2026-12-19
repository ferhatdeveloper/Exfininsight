import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n';
import { cn } from '@/app/components/ui/utils';

const NAVY = '#0b1f3a';

const STEPS = [
  { key: 'stepQuery', fallback: 'Sorgu' },
  { key: 'stepData', fallback: 'Veri' },
  { key: 'stepSummary', fallback: 'Özet' },
] as const;

const BAR_HEIGHTS = [38, 62, 48, 78, 44, 70, 52, 86, 40, 64, 56, 72];
const GRID_COLS = 6;
const GRID_ROWS = 5;

type Props = {
  className?: string;
  /** Yüklenen satır bilgisi (üst toolbar ile uyumlu) */
  progressLabel?: string | null;
};

export function ReportAnalyticsLoading({ className, progressLabel }: Props) {
  const { t, tf } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setStepIndex((i) => (i + 1) % STEPS.length);
    }, 1600);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const activeStep = reduceMotion ? 0 : stepIndex;

  return (
    <div
      className={cn(
        'relative flex flex-1 min-h-[40vh] h-full flex-col overflow-hidden bg-[#f6f7f9]',
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      {/* Flat navy analytical plane */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage: `
            linear-gradient(${NAVY} 1px, transparent 1px),
            linear-gradient(90deg, ${NAVY} 1px, transparent 1px)
          `,
          backgroundSize: '24px 24px',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-24"
        style={{
          background: `linear-gradient(180deg, ${NAVY}12 0%, transparent 100%)`,
        }}
      />

      <div className="relative z-[1] flex flex-1 flex-col gap-4 p-4 sm:p-6 max-w-5xl w-full mx-auto">
        {/* Header copy */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p
              className="text-[11px] font-semibold tracking-[0.14em] uppercase"
              style={{ color: NAVY }}
            >
              EXFIN Insight
            </p>
            <h2 className="mt-1 text-[17px] sm:text-[18px] font-semibold tracking-tight text-slate-900">
              {t('reports.executing')}…
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-500">
              {tf('reports.viewer.loadingHint', 'Analitik görünüm hazırlanıyor')}
            </p>
          </div>

          {/* Step rail */}
          <ol className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0" aria-label={tf('reports.viewer.loadingSteps', 'Yükleme adımları')}>
            {STEPS.map((step, i) => {
              const done = i < activeStep;
              const current = i === activeStep;
              return (
                <li key={step.key} className="flex items-center gap-1 sm:gap-1.5">
                  {i > 0 ? (
                    <span
                      className={cn(
                        'hidden sm:block h-px w-4',
                        done || current ? 'bg-slate-400' : 'bg-slate-200',
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[11px] font-medium tabular-nums transition-colors',
                      current
                        ? 'border-slate-800 bg-slate-900 text-white'
                        : done
                          ? 'border-slate-300 bg-white text-slate-700'
                          : 'border-slate-200 bg-white/80 text-slate-400',
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-[1px]',
                        current
                          ? reduceMotion
                            ? 'bg-white'
                            : 'bg-white animate-pulse'
                          : done
                            ? 'bg-slate-500'
                            : 'bg-slate-300',
                      )}
                      aria-hidden
                    />
                    {tf(`reports.viewer.${step.key}`, step.fallback)}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {progressLabel ? (
          <p className="text-[11px] tabular-nums text-slate-500 -mt-2">{progressLabel}</p>
        ) : null}

        {/* KPI stubs */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-sm border border-slate-200 bg-white px-3 py-2.5 space-y-2"
            >
              <div
                className={cn(
                  'h-2 w-14 rounded-[1px] bg-slate-200',
                  !reduceMotion && 'animate-pulse',
                )}
                style={!reduceMotion ? { animationDelay: `${i * 120}ms` } : undefined}
              />
              <div
                className={cn(
                  'h-5 w-20 rounded-[1px]',
                  !reduceMotion && 'animate-pulse',
                )}
                style={{
                  backgroundColor: `${NAVY}${i === 0 ? '22' : '14'}`,
                  animationDelay: !reduceMotion ? `${i * 120 + 80}ms` : undefined,
                }}
              />
            </div>
          ))}
        </div>

        {/* Chart + grid skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-3 sm:gap-4 flex-1 min-h-0">
          {/* Bar / line ghost */}
          <div className="rounded-sm border border-slate-200 bg-white p-3 sm:p-4 flex flex-col min-h-[160px]">
            <div className="flex items-center justify-between mb-3">
              <div
                className={cn('h-2.5 w-24 rounded-[1px] bg-slate-200', !reduceMotion && 'animate-pulse')}
              />
              <div className="h-2 w-10 rounded-[1px] bg-slate-100" />
            </div>
            <div className="relative flex-1 flex items-end gap-[5px] sm:gap-1.5 px-0.5 pb-1 min-h-[100px]">
              {/* subtle baseline */}
              <div className="absolute inset-x-0 bottom-0 h-px bg-slate-100" />
              {BAR_HEIGHTS.map((h, i) => (
                <div
                  key={i}
                  className={cn(
                    'flex-1 rounded-t-[1px] origin-bottom',
                    !reduceMotion && 'exfin-bar-pulse',
                  )}
                  style={{
                    height: `${h}%`,
                    backgroundColor: i % 3 === 0 ? NAVY : `${NAVY}33`,
                    opacity: reduceMotion ? 0.55 : undefined,
                    animationDelay: !reduceMotion ? `${i * 90}ms` : undefined,
                  }}
                />
              ))}
              {/* faint line ghost */}
              <svg
                className="pointer-events-none absolute inset-x-2 top-2 bottom-3 opacity-40"
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
                aria-hidden
              >
                <polyline
                  fill="none"
                  stroke={NAVY}
                  strokeWidth="1.2"
                  strokeDasharray={reduceMotion ? undefined : '3 3'}
                  points="0,28 12,22 24,30 36,14 48,18 60,10 72,16 84,8 100,12"
                />
              </svg>
            </div>
          </div>

          {/* Table grid stub */}
          <div className="rounded-sm border border-slate-200 bg-white overflow-hidden flex flex-col min-h-[160px]">
            <div
              className="grid gap-px border-b border-slate-200 bg-slate-100/80 px-2 py-2"
              style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: GRID_COLS }).map((_, i) => (
                <div
                  key={i}
                  className={cn(
                    'h-2 rounded-[1px] bg-slate-300/70',
                    !reduceMotion && 'animate-pulse',
                  )}
                  style={{ width: i === 0 ? '75%' : '50%' }}
                />
              ))}
            </div>
            <div className="flex-1 flex flex-col gap-px bg-slate-100/60 p-px">
              {Array.from({ length: GRID_ROWS }).map((_, row) => (
                <div
                  key={row}
                  className="grid flex-1 gap-px bg-white px-2 py-2"
                  style={{ gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: GRID_COLS }).map((_, col) => (
                    <div
                      key={col}
                      className={cn(
                        'h-2 self-center rounded-[1px]',
                        col === 0 ? 'bg-slate-200 w-[85%]' : 'bg-slate-100 w-[60%]',
                        !reduceMotion && 'animate-pulse',
                      )}
                      style={
                        !reduceMotion
                          ? { animationDelay: `${(row * GRID_COLS + col) * 40}ms` }
                          : undefined
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="text-center text-[12px] text-slate-400 shrink-0">
          {t('common.pleaseWait')}
        </p>
      </div>

      <style>{`
        @keyframes exfin-bar-pulse-kf {
          0%, 100% { transform: scaleY(0.72); opacity: 0.45; }
          50% { transform: scaleY(1); opacity: 0.9; }
        }
        .exfin-bar-pulse {
          animation: exfin-bar-pulse-kf 2.4s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .exfin-bar-pulse { animation: none !important; }
        }
      `}</style>
    </div>
  );
}

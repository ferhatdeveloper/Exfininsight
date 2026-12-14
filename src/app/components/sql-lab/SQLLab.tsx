import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Code2, BoxSelect, Zap } from 'lucide-react';
import { cn } from '@/app/components/ui/utils';
import { SQLLabEditor } from './SQLLabEditor';
import { SQLProfiler } from './SQLProfiler';
import { VisualQueryDesigner } from '@/app/components/view-builder/VisualQueryDesigner';

type LabMode = 'sql' | 'view' | 'profiler';

const MODES: Array<{ id: LabMode; label: string; hint: string; icon: typeof Code2 }> = [
  { id: 'sql', label: 'SQL Editör', hint: 'T-SQL yaz · çalıştır', icon: Code2 },
  { id: 'view', label: 'View Builder', hint: 'ERP sorgu · görsel tasarım', icon: BoxSelect },
  { id: 'profiler', label: 'Profiler', hint: 'Sonuç · grafik önerisi', icon: Zap },
];

function parseMode(raw: string | null): LabMode {
  if (raw === 'view' || raw === 'view-builder' || raw === 'builder') return 'view';
  if (raw === 'profiler' || raw === 'sql-profiler') return 'profiler';
  return 'sql';
}

export function SQLLab() {
  const [params, setParams] = useSearchParams();
  const mode = useMemo(() => parseMode(params.get('mode')), [params]);

  const setMode = useCallback(
    (next: LabMode) => {
      if (next === 'sql') {
        setParams({}, { replace: true });
      } else {
        setParams({ mode: next }, { replace: true });
      }
    },
    [setParams],
  );

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] min-h-0 bg-[#0f172a]">
      <div className="shrink-0 border-b border-slate-800 bg-[#0b1220] px-3 sm:px-4">
        <div className="flex flex-wrap items-center gap-1 py-2">
          <p className="mr-2 hidden sm:block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            SQL Lab
          </p>
          {MODES.map(({ id, label, hint, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                title={hint}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors',
                  active
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100',
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {mode === 'sql' && (
          <SQLLabEditor
            embedded
            onOpenViewBuilder={() => setMode('view')}
          />
        )}
        {mode === 'view' && (
          <VisualQueryDesigner embedded onBack={() => setMode('sql')} />
        )}
        {mode === 'profiler' && (
          <div className="h-full overflow-auto bg-slate-50">
            <SQLProfiler />
          </div>
        )}
      </div>
    </div>
  );
}

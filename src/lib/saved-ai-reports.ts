/**
 * AI / gruplama ile üretilen rapor tanımları (Mind sheet benzeri local kayıt).
 * Query pool’a yazılamazsa localStorage; Canlı Panel pin ile bağlanır.
 */

import { addDashboardPin } from '@/lib/dashboard-pins';
import type { MindMasterItem } from '@/lib/mind-insight-model';

export type SavedAiReport = {
  id: string;
  name: string;
  description?: string;
  category: string;
  /** Kaynak pool query id (varsa) */
  sourceQueryId?: string;
  /** AI üretilen veya kullanıcı SQL */
  sql?: string;
  /** DevEx groupBy kolon id */
  groupByColumnId?: string | null;
  /** Görünür kolon sırası */
  columnOrder?: string[];
  masterItems?: MindMasterItem[];
  vizKind?: 'kpi' | 'table' | 'bar';
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = 'exfin_saved_ai_reports';
export const SAVED_AI_REPORTS_EVENT = 'exfin:saved-ai-reports-changed';

function readRaw(): SavedAiReport[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRaw(list: SavedAiReport[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  window.dispatchEvent(new CustomEvent(SAVED_AI_REPORTS_EVENT, { detail: list }));
}

export function listSavedAiReports(): SavedAiReport[] {
  return readRaw();
}

export function getSavedAiReport(id: string): SavedAiReport | undefined {
  return readRaw().find((r) => r.id === id);
}

export function saveAiReport(
  input: Omit<SavedAiReport, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): SavedAiReport {
  const now = new Date().toISOString();
  const list = readRaw();
  const id = input.id || `ai-rpt-${Date.now()}`;
  const existing = list.find((r) => r.id === id);
  const next: SavedAiReport = {
    id,
    name: input.name,
    description: input.description,
    category: input.category || 'AI Raporlar',
    sourceQueryId: input.sourceQueryId,
    sql: input.sql,
    groupByColumnId: input.groupByColumnId ?? null,
    columnOrder: input.columnOrder,
    masterItems: input.masterItems,
    vizKind: input.vizKind || 'table',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  const filtered = list.filter((r) => r.id !== id);
  filtered.unshift(next);
  writeRaw(filtered.slice(0, 50));
  return next;
}

export function deleteSavedAiReport(id: string): void {
  writeRaw(readRaw().filter((r) => r.id !== id));
}

/** Raporu kaydet + Canlı Panel’e pin */
export function saveAiReportAndPinToDashboard(
  input: Omit<SavedAiReport, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
): SavedAiReport {
  const report = saveAiReport(input);
  addDashboardPin({
    queryId: report.id,
    name: report.name,
    category: report.category,
    description: report.description,
    kind: report.vizKind || 'table',
  });
  return report;
}

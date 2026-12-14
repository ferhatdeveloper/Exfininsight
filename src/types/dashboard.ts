// Dashboard type definitions for EXFIN Insight

export interface ChartConfig {
  id: string;
  type: 'line' | 'bar' | 'pie' | 'area' | 'kpi' | 'table' | 'scatter' | 'pivot';
  title: string;
  dataSource: string;
  query: string;
  color: string;
  data: any[];
  /** API query pool id (GET /queries/{id}/run) — canlı widget */
  apiQueryId?: string;
  pivotConfig?: {
    rows: string[];
    columns: string[];
    values: string[];
    aggregation: 'sum' | 'count' | 'avg' | 'min' | 'max';
  };
}

export interface LayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  static?: boolean;
}

export interface Dashboard {
  id: string;
  name: string;
  description: string;
  category: 'sales' | 'inventory' | 'finance' | 'customer' | 'custom';
  dataSource: 'LOGO' | 'NEBIM' | 'MIXED';
  charts: ChartConfig[];
  layouts: LayoutItem[];
  createdAt: Date;
  updatedAt: Date;
  isFavorite: boolean;
  isTemplate: boolean;
  thumbnail?: string;
  tags?: string[];
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  thumbnail: string;
  charts: ChartConfig[];
  layouts: LayoutItem[];
  dataSource: 'LOGO' | 'NEBIM' | 'MIXED';
  /** true → OperationalDashboard (canlı API), mock şablon değil */
  live?: boolean;
}

export interface Report {
  id: string;
  name: string;
  category: string;
  charts: ChartConfig[];
  layouts: LayoutItem[];
}

export interface ReportCategory {
  id: string;
  name: string;
  icon: any;
  reports: Report[];
  expanded?: boolean;
}
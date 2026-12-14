/**
 * Dashboard’larım viewer / rapor görünümü.
 * Eski mock (ABC Ltd, XYZ…) kaldırıldı → canlı Cari Hesap Analizi.
 */

import { CariHesapAnaliziDashboard } from './CariHesapAnaliziDashboard';
import type { Dashboard } from '@/types/dashboard';

interface ERPDashboardProps {
  initialDashboard?: Dashboard;
  onBack?: () => void;
  onEdit?: () => void;
  onOpenAging?: () => void;
}

export function ERPDashboard({
  initialDashboard,
  onBack,
  onOpenAging,
}: ERPDashboardProps = {}) {
  return (
    <CariHesapAnaliziDashboard
      title={initialDashboard?.name || 'Cari Hesap Analizi'}
      onBack={onBack}
      onOpenAging={onOpenAging}
    />
  );
}

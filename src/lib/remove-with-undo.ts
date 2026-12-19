/**
 * Kart kaldırma sonrası kısa süreli Geri al (toast action).
 */

import { toast } from 'sonner';
import { addDashboardPin, removeDashboardPin, type DashboardPin } from '@/lib/dashboard-pins';
import {
  ensurePanelFavorites,
  removePanelFavorite,
  type PanelFavorite,
} from '@/lib/panel-favorites';

export const REMOVE_UNDO_MS = 9000;

export type UndoLabels = {
  removed: string;
  undo: string;
};

export function removeDashboardPinWithUndo(
  pin: DashboardPin,
  labels: UndoLabels,
  onChanged?: () => void,
): void {
  removeDashboardPin(pin.queryId);
  onChanged?.();
  toast.success(labels.removed, {
    duration: REMOVE_UNDO_MS,
    action: {
      label: labels.undo,
      onClick: () => {
        addDashboardPin({
          queryId: pin.queryId,
          name: pin.name,
          category: pin.category,
          description: pin.description,
          kind: pin.kind,
          addedAt: pin.addedAt,
        });
        onChanged?.();
      },
    },
  });
}

export function removePanelFavoriteWithUndo(
  fav: PanelFavorite,
  labels: UndoLabels,
  onChanged?: () => void,
): void {
  removePanelFavorite(fav.key);
  onChanged?.();
  toast.success(labels.removed, {
    duration: REMOVE_UNDO_MS,
    action: {
      label: labels.undo,
      onClick: () => {
        ensurePanelFavorites([
          {
            key: fav.key,
            kind: fav.kind,
            id: fav.id,
            name: fav.name,
            description: fav.description,
            accent: fav.accent,
            parentId: fav.parentId,
          },
        ]);
        onChanged?.();
      },
    },
  });
}

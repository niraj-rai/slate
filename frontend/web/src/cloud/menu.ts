import { CloudDownload, CloudUpload, type LucideIcon } from 'lucide-react';
import { useStore } from '../store/store';
import type { TKey } from '../i18n';

/**
 * Cloud entries for the main menu's Open and Save groups. Kept as data so the menu can place them
 * wherever its layout puts file actions.
 */
export const cloudMenuItems: { id: string; labelKey: TKey; icon: LucideIcon; run: () => void }[] = [
  { id: 'cloud-open', labelKey: 'cloud.menuOpen', icon: CloudDownload, run: () => useStore.getState().set({ cloudOpen: 'open' }) },
  { id: 'cloud-save', labelKey: 'cloud.menuSave', icon: CloudUpload, run: () => useStore.getState().set({ cloudOpen: 'save' }) },
];

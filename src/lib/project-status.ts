/**
 * Display labels and badge styles for project progress status.
 *
 * The values themselves come from src/lib/visibility.ts and are independent of
 * the publish state: an upcoming project can be published, and a completed
 * project can still be a draft.
 */

import type { ProgressStatus } from './visibility';

type BadgeTone = 'primary' | 'accent' | 'neutral' | 'outline';

export interface ProgressMeta {
  label: string;
  tone: BadgeTone;
  description: string;
}

export const PROGRESS_META: Record<ProgressStatus, ProgressMeta> = {
  completed: {
    label: 'Completed',
    tone: 'primary',
    description: 'Finished work you can visit or ask us about.',
  },
  in_progress: {
    label: 'In progress',
    tone: 'accent',
    description: 'Work our team is busy with on site right now.',
  },
  upcoming: {
    label: 'Upcoming',
    tone: 'neutral',
    description: 'Work that has been agreed and will start soon.',
  },
};

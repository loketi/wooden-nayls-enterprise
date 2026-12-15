/**
 * Plain-English labels for publish states, shared by the dashboard, project
 * list and edit form. The rule that decides whether a row is public stays in
 * src/lib/visibility.ts.
 */

import type { PublishState } from './visibility';

type BadgeTone = 'primary' | 'accent' | 'neutral' | 'outline';

export interface PublishMeta {
  label: string;
  tone: BadgeTone;
  /** What the state means, in words the owner will recognise. */
  help: string;
}

export const PUBLISH_META: Record<PublishState, PublishMeta> = {
  draft: {
    label: 'Draft',
    tone: 'neutral',
    help: 'Only you can see this. It is not on the website.',
  },
  scheduled: {
    label: 'Scheduled',
    tone: 'accent',
    help: 'It appears on the website automatically at the time you chose.',
  },
  published: {
    label: 'Published',
    tone: 'primary',
    help: 'This is on the public website now.',
  },
  archived: {
    label: 'Archived',
    tone: 'outline',
    help: 'Hidden from the website. You can restore it as a draft later.',
  },
};

/** The order used by the dashboard and list summaries. */
export const PUBLISH_STATE_ORDER: PublishState[] = [
  'published',
  'scheduled',
  'draft',
  'archived',
];

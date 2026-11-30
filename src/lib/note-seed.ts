import type { Note } from './types';

/** Sample notes for demo mode. Not real business notes. */
export const DEMO_NOTES: Note[] = [
  {
    id: 'demo-sourcing',
    created: '2026-11-28T09:00:00',
    updated: '2026-11-28T09:00:00',
    category: 'Sourcing',
    text: 'Check Thursday drops before the weekly budget resets.',
    done: false,
  },
  {
    id: 'demo-app',
    created: '2026-11-27T18:30:00',
    updated: '2026-11-27T18:30:00',
    category: 'App improvements',
    text: 'Swap the app icon later by replacing the PNG files in public/icons, keeping the same names.',
    done: false,
  },
  {
    id: 'demo-general',
    created: '2026-11-26T12:00:00',
    updated: '2026-11-26T12:00:00',
    category: 'General',
    text: 'Put outsole, insole, and size-label photos at the end of each set.',
    done: true,
  },
];

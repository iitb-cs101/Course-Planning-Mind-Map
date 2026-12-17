export const TEMPLATES = [
  { kind: 'template', id: 'theory', label: 'Theory', file: 'theory.csv', rootTitle: 'Theory' },
  { kind: 'template', id: 'labs',   label: 'Labs',   file: 'labs.csv',   rootTitle: 'Labs' },
  { kind: 'template', id: 'cs101',  label: 'CS101',  file: 'cs101.csv',  rootTitle: 'CS101' }
];

export const TASK_PALETTE = ['#4a78ff', '#f59a4a', '#37ad82', '#8d72d8', '#df6c79', '#4aa1b9'];
export const ROLE_PALETTE = ['#7478c9', '#e49a4a', '#37ad82', '#df6c79', '#5aa0c8', '#9c79b4'];
export const LAYOUT_LABELS = { radial: 'Radial', tree: 'Tree', timeline: 'Timeline' };

export const MAX_HISTORY = 50;
export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.0;
export const ZOOM_STEP = 0.1;

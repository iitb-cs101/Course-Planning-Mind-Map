import { TEMPLATES } from './constants.js';
import { PlanStorage } from './storage.js';

export const templateCache = new Map();

export const state = {
  activePlan: TEMPLATES[0],
  isDirty: false,
  savedSnapshotCSV: '',
  undoStack: [],
  redoStack: [],

  tasks: [],
  roleColumns: [],
  timingPhases: [],
  roleMeta: { All: { dot: '#182037' } },

  activeRoles: new Set(),
  activeTiming: 'All',
  search: '',
  zoom: 1,
  layoutMode: 'radial',

  canvasWidth: 1760,
  canvasHeight: 650,
  rootExpanded: true,
  expanded: new Set(),
  expandedSubtasks: new Set(),
  autoCollapse: PlanStorage.getAutoCollapse(),
  prevRenderedKeys: new Set()
};

import { MAX_HISTORY } from './constants.js';
import { state } from './state.js';
import { serializeToCSV } from './csv.js';
import { showToast } from './utils.js';
import { renderRoles, renderTimings, renderLegend } from './filters.js';
import { layout } from './layouts/index.js';
import { rebuildDerivedState, markDirty } from './plans.js';

export function cloneTasksData(list) {
  return list.map(t => ({
    no: t.no,
    title: t.title,
    color: t.color,
    subtasks: t.subtasks.map(s => ({
      title: s.title,
      timing: s.timing,
      roles: s.roles.map(r => ({ name: r.name, text: r.text }))
    }))
  }));
}

export function captureSnapshot(label = '') {
  return {
    label,
    tasks: cloneTasksData(state.tasks),
    rootExpanded: state.rootExpanded,
    expanded: [...state.expanded],
    expandedSubtasks: [...state.expandedSubtasks]
  };
}

export function updateHistoryUI() {
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');
  if (!undoBtn || !redoBtn) return;
  undoBtn.disabled = state.undoStack.length === 0;
  redoBtn.disabled = state.redoStack.length === 0;
  const lastUndo = state.undoStack[state.undoStack.length - 1];
  const lastRedo = state.redoStack[state.redoStack.length - 1];
  undoBtn.title = lastUndo?.label ? `Undo: ${lastUndo.label} (Ctrl+Z)` : 'Undo (Ctrl+Z)';
  redoBtn.title = lastRedo?.label ? `Redo: ${lastRedo.label} (Ctrl+Y)` : 'Redo (Ctrl+Y)';
}

export function clearHistory() {
  state.undoStack = [];
  state.redoStack = [];
  state.savedSnapshotCSV = state.tasks.length ? serializeToCSV(state.tasks, state.roleColumns) : '';
  updateHistoryUI();
}

export function pushUndoSnapshot(label) {
  state.undoStack.push(captureSnapshot(label));
  if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();
  state.redoStack = [];
  updateHistoryUI();
}

export function restoreSnapshot(snap) {
  state.tasks = cloneTasksData(snap.tasks);
  state.rootExpanded = snap.rootExpanded;
  state.expanded = new Set(snap.expanded);
  state.expandedSubtasks = new Set(snap.expandedSubtasks);
  rebuildDerivedState();
  markDirty(serializeToCSV(state.tasks, state.roleColumns) !== state.savedSnapshotCSV);
  updateHistoryUI();
  renderRoles();
  renderTimings();
  renderLegend();
  layout();
}

export function undoEdit() {
  if (!state.undoStack.length) return;
  const prev = state.undoStack.pop();
  state.redoStack.push(captureSnapshot(prev.label));
  restoreSnapshot(prev);
  showToast(prev.label ? `Undid: ${prev.label}` : 'Undone');
}

export function redoEdit() {
  if (!state.redoStack.length) return;
  const next = state.redoStack.pop();
  state.undoStack.push(captureSnapshot(next.label));
  restoreSnapshot(next);
  showToast(next.label ? `Redid: ${next.label}` : 'Redone');
}

import { TEMPLATES, TASK_PALETTE, ROLE_PALETTE, LAYOUT_LABELS } from './constants.js';
import { state, templateCache } from './state.js';
import { parseCSV, serializeToCSV } from './csv.js';
import { PlanStorage } from './storage.js';
import { escapeHTML, showToast } from './utils.js';
import { renderRoles, renderTimings, renderLegend } from './filters.js';
import { fitToView } from './viewport.js';
import { layout } from './layouts/index.js';
import { clearHistory, updateHistoryUI } from './history.js';
import { openConfirmModal } from './editor.js';

export async function fetchTemplate(tpl) {
  try {
    const response = await fetch(encodeURI(tpl.file), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Could not load ${tpl.file} (HTTP ${response.status})`);
    templateCache.set(tpl.id, { text: await response.text(), error: null });
  } catch (error) {
    templateCache.set(tpl.id, { text: null, error: error.message || `Could not load ${tpl.file}` });
  }
}

export function populateTemplateSelect() {
  const select = document.getElementById('templateSelect');
  const savedPlans = PlanStorage.listSaved();
  const defaultId = PlanStorage.getDefaultPlanId();
  const tplGroup = `<optgroup label="Templates (Read-Only)">${TEMPLATES.map(tpl => {
    const star = tpl.id === defaultId ? ' ★' : '';
    return `<option value="${escapeHTML(tpl.id)}">${escapeHTML(tpl.label)} (${escapeHTML(tpl.file)})${star}</option>`;
  }).join('')}</optgroup>`;
  const savedGroup = savedPlans.length
    ? `<optgroup label="Saved Plans">${savedPlans.map(p => {
        const star = p.id === defaultId ? ' ★' : '';
        return `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}${star}</option>`;
      }).join('')}</optgroup>`
    : '';
  select.innerHTML = tplGroup + savedGroup;
  select.value = state.activePlan.id;
}

export function updateDefaultUI() {
  const btn = document.getElementById('defaultPlanBtn');
  if (!btn) return;
  const isDefault = PlanStorage.getDefaultPlanId() === state.activePlan.id;
  btn.textContent = isDefault ? '★' : '☆';
  btn.classList.toggle('is-default', isDefault);
  btn.title = isDefault
    ? `Default plan on reload ("${state.activePlan.label}") — click to unset`
    : `Set "${state.activePlan.label}" as default plan on reload`;
  btn.setAttribute('aria-pressed', String(isDefault));
}

export function toggleDefaultPlan() {
  const currentDefault = PlanStorage.getDefaultPlanId();
  if (currentDefault === state.activePlan.id) {
    PlanStorage.setDefaultPlanId(null);
    populateTemplateSelect();
    updateDefaultUI();
    showToast('Default plan cleared (reloads will open Theory)');
  } else {
    PlanStorage.setDefaultPlanId(state.activePlan.id);
    populateTemplateSelect();
    updateDefaultUI();
    showToast(`Default plan set to "${state.activePlan.label}"`);
  }
}

export function updatePlanHeader(plan) {
  const title = plan.rootTitle || plan.label;
  document.title = `${state.isDirty ? '• ' : ''}${title} — Mind Map`;
  document.getElementById('brandTitle').textContent = title;
  const suffix = state.isDirty
    ? 'Unsaved edits'
    : (plan.kind === 'saved' ? 'Saved plan (browser)' : 'Template (read-only)');
  document.getElementById('brandSubtitle').textContent = `${plan.file} · ${suffix}`;
  document.getElementById('rootTitle').textContent = title;
}

export function updateDirtyUI() {
  const isSaved = state.activePlan.kind === 'saved';
  document.getElementById('dirtyBadge').classList.toggle('show', state.isDirty);
  const saveBtn = document.getElementById('saveBtn');
  const saveAsBtn = document.getElementById('saveAsBtn');
  saveBtn.classList.toggle('hidden', !(isSaved && state.isDirty));
  saveBtn.classList.toggle('primary', isSaved && state.isDirty);
  saveAsBtn.classList.toggle('primary', !isSaved && state.isDirty);

  const renameItem = document.getElementById('renameSavedPlan');
  const discardItem = document.getElementById('discardEdits');
  const deleteItem = document.getElementById('deleteSavedPlan');
  const divider = document.getElementById('planActionsDivider');
  renameItem.classList.toggle('hidden', !isSaved);
  discardItem.classList.toggle('hidden', !state.isDirty);
  deleteItem.classList.toggle('hidden', !isSaved);
  divider.classList.toggle('hidden', !state.isDirty && !isSaved);
  updateDefaultUI();
  updatePlanHeader(state.activePlan);
}

export function markDirty(dirty = true) {
  state.isDirty = dirty;
  updateDirtyUI();
}

export function showLoadError(message) {
  state.tasks = [];
  state.roleColumns = [];
  state.timingPhases = [];
  state.roleMeta = { All: { dot: '#182037' } };
  state.rootExpanded = false;
  state.expanded = new Set();
  state.expandedSubtasks = new Set();
  state.prevRenderedKeys = new Set();
  state.isDirty = false;
  state.undoStack = [];
  state.redoStack = [];
  state.savedSnapshotCSV = '';
  updateDirtyUI();
  updateHistoryUI();
  renderRoles();
  renderTimings();
  renderLegend();
  layout();
  const emptyEl = document.getElementById('empty');
  emptyEl.style.display = 'block';
  emptyEl.textContent = message;
  if (state.layoutMode === 'timeline') {
    document.getElementById('timelineView').innerHTML = `<div class="tl-empty">${escapeHTML(message)}</div>`;
  }
}

export function resolvePlanById(planId) {
  const tpl = TEMPLATES.find(t => t.id === planId);
  if (tpl) return tpl;
  const saved = PlanStorage.getById(planId);
  if (saved) {
    return {
      kind: 'saved',
      id: saved.id,
      label: saved.name,
      file: saved.file,
      rootTitle: saved.name,
      baseTemplateId: saved.baseTemplateId,
      csvText: saved.csvText
    };
  }
  return TEMPLATES[0];
}

export async function selectPlan(planId, { silent = false, force = false } = {}) {
  const select = document.getElementById('templateSelect');
  if (state.isDirty && !force) {
    const target = resolvePlanById(planId);
    select.value = state.activePlan.id;
    openConfirmModal({
      title: 'Discard unsaved edits?',
      message: `You have unsaved changes in "${state.activePlan.label}". Switch to "${target.label}" and discard them?`,
      confirmLabel: 'Discard & Switch',
      danger: true,
      onConfirm: () => selectPlan(planId, { silent, force: true })
    });
    return;
  }

  const plan = resolvePlanById(planId);
  state.activePlan = plan;
  state.isDirty = false;
  populateTemplateSelect();
  updateDirtyUI();

  let csvText = null, loadError = null;
  if (plan.kind === 'saved') {
    csvText = plan.csvText;
    if (!csvText) loadError = `Saved plan "${plan.label}" is empty.`;
  } else {
    let entry = templateCache.get(plan.id);
    if (!entry || entry.error) {
      await fetchTemplate(plan);
      entry = templateCache.get(plan.id);
    }
    csvText = entry?.text || null;
    loadError = entry?.error || null;
  }

  state.activeRoles = new Set();
  state.activeTiming = 'All';
  state.search = '';
  document.getElementById('search').value = '';

  if (csvText) {
    try {
      buildFromCSV(csvText);
      if (state.layoutMode === 'timeline') document.getElementById('viewport').scrollTop = 0;
      if (!silent) showToast(`Loaded ${plan.kind === 'saved' ? 'saved plan' : 'template'}: ${plan.label}`);
    } catch (error) {
      showLoadError(error.message);
    }
  } else {
    showLoadError(loadError || `Could not load ${plan.file}`);
  }
}

export function updateDefaultLayoutUI() {
  const btn = document.getElementById('defaultLayoutBtn');
  if (!btn) return;
  const savedDefault = PlanStorage.getDefaultLayoutMode();
  const isDefault = savedDefault === state.layoutMode;
  const label = LAYOUT_LABELS[state.layoutMode] || state.layoutMode;
  btn.textContent = isDefault ? '★' : '☆';
  btn.classList.toggle('is-default', isDefault);
  btn.title = isDefault
    ? `Default view on reload (${label}) — click to unset`
    : `Set ${label} as default view on reload`;
  btn.setAttribute('aria-pressed', String(isDefault));
}

export function toggleDefaultLayout() {
  const currentDefault = PlanStorage.getDefaultLayoutMode();
  const label = LAYOUT_LABELS[state.layoutMode] || state.layoutMode;
  if (currentDefault === state.layoutMode) {
    PlanStorage.setDefaultLayoutMode(null);
    updateDefaultLayoutUI();
    showToast('Default view cleared (reloads will open Radial)');
  } else {
    PlanStorage.setDefaultLayoutMode(state.layoutMode);
    updateDefaultLayoutUI();
    showToast(`Default view set to ${label}`);
  }
}

export async function preloadTemplates() {
  populateTemplateSelect();
  const params = new URLSearchParams(window.location.search);
  const requestedView = (params.get('view') || '').toLowerCase();
  const initialLayout = ['radial', 'tree', 'timeline'].includes(requestedView)
    ? requestedView
    : (PlanStorage.getDefaultLayoutMode() || 'radial');
  state.layoutMode = initialLayout;
  document.getElementById('modeRadial').classList.toggle('active', state.layoutMode === 'radial');
  document.getElementById('modeTree').classList.toggle('active', state.layoutMode === 'tree');
  document.getElementById('modeTimeline').classList.toggle('active', state.layoutMode === 'timeline');
  updateDefaultLayoutUI();

  await Promise.all(TEMPLATES.map(fetchTemplate));
  const requested = params.get('template');
  const defaultId = PlanStorage.getDefaultPlanId();
  const resolveAvailable = id => {
    if (!id) return null;
    const tpl = TEMPLATES.find(t => t.id === id);
    if (tpl && templateCache.get(tpl.id)?.text) return tpl.id;
    const saved = PlanStorage.getById(id);
    if (saved && saved.csvText) return saved.id;
    return null;
  };
  const initialId = resolveAvailable(requested)
    || resolveAvailable(defaultId)
    || (TEMPLATES.find(t => templateCache.get(t.id)?.text)?.id)
    || TEMPLATES[0].id;
  await selectPlan(initialId, { silent: true, force: true });
}

export function buildFromCSV(text) {
  const parsed = parseCSV(text);
  if (!parsed.length) throw new Error('The CSV file contains no data rows.');

  const firstRow = parsed[0];
  const structural = ['No.', 'Task', 'Sub-Task', 'When to do'];
  state.roleColumns = Object.keys(firstRow).filter(name => name && !structural.includes(name));

  state.roleMeta = { All: { dot: '#182037' } };
  state.roleColumns.forEach((role, i) => {
    state.roleMeta[role] = { dot: ROLE_PALETTE[i % ROLE_PALETTE.length] };
  });

  state.tasks = [];
  state.timingPhases = [];
  const taskByKey = new Map();
  let currentTask = null;
  for (const r of parsed) {
    const taskTitle = (r.Task || '').trim();
    if (taskTitle) {
      const taskKey = taskTitle.replace(/\s+/g, ' ').toLowerCase();
      if (taskByKey.has(taskKey)) {
        currentTask = taskByKey.get(taskKey);
      } else {
        currentTask = { no: String(state.tasks.length + 1), title: taskTitle, subtasks: [], color: null };
        state.tasks.push(currentTask);
        taskByKey.set(taskKey, currentTask);
      }
    }
    if (currentTask && r['Sub-Task']) {
      const timing = r['When to do'] || '';
      if (timing && !state.timingPhases.includes(timing)) state.timingPhases.push(timing);
      currentTask.subtasks.push({
        title: r['Sub-Task'],
        timing,
        roles: state.roleColumns.filter(role => r[role] && r[role].trim()).map(role => ({ name: role, text: r[role] }))
      });
    }
  }
  state.tasks = state.tasks.filter(t => t.subtasks.length > 0);
  state.tasks.forEach((t, i) => {
    t.no = String(i + 1);
    t.color = TASK_PALETTE[i % TASK_PALETTE.length];
  });

  state.rootExpanded = true;
  state.expanded = new Set();
  state.expandedSubtasks = new Set();
  state.prevRenderedKeys = new Set();
  document.getElementById('empty').textContent = 'No tasks match the current filters.';
  clearHistory();

  renderRoles();
  renderTimings();
  renderLegend();
  layout();
  fitToView();
}

export function rebuildDerivedState() {
  state.timingPhases = [];
  state.tasks.forEach((t, ti) => {
    t.no = String(ti + 1);
    if (!t.color) t.color = TASK_PALETTE[ti % TASK_PALETTE.length];
    t.subtasks.forEach(s => {
      if (s.timing && !state.timingPhases.includes(s.timing)) state.timingPhases.push(s.timing);
    });
  });
  if (state.activeTiming !== 'All' && !state.timingPhases.includes(state.activeTiming)) state.activeTiming = 'All';
  if (state.activeRoles.size > 0) {
    for (const r of [...state.activeRoles]) {
      if (!state.roleColumns.includes(r)) state.activeRoles.delete(r);
    }
    if (state.roleColumns.length > 0 && state.activeRoles.size >= state.roleColumns.length) state.activeRoles.clear();
  }
  const datalist = document.getElementById('timingSuggestions');
  if (datalist) {
    datalist.innerHTML = state.timingPhases.map(p => `<option value="${escapeHTML(p)}"></option>`).join('');
  }
}

export function refreshAfterEdit({ ensureVisibleSub = null } = {}) {
  rebuildDerivedState();
  if (ensureVisibleSub) {
    if (state.activeTiming !== 'All' && (ensureVisibleSub.timing || 'Unscheduled') !== state.activeTiming) state.activeTiming = 'All';
    if (state.activeRoles.size > 0 && !ensureVisibleSub.roles.some(r => state.activeRoles.has(r.name))) state.activeRoles.clear();
  }
  markDirty(serializeToCSV(state.tasks, state.roleColumns) !== state.savedSnapshotCSV);
  updateHistoryUI();
  renderRoles();
  renderTimings();
  renderLegend();
  layout();
}

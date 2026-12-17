import { TEMPLATES, TASK_PALETTE } from './constants.js';
import { state } from './state.js';
import { parseCSV, serializeToCSV } from './csv.js';
import { PlanStorage } from './storage.js';
import { escapeHTML, showToast } from './utils.js';
import { pushUndoSnapshot } from './history.js';
import {
  populateTemplateSelect,
  updateDirtyUI,
  selectPlan,
  rebuildDerivedState,
  refreshAfterEdit
} from './plans.js';

let modalSubmitHandler = null;

function getModalBackdrop() { return document.getElementById('modalBackdrop'); }
function getModalForm() { return document.getElementById('modalForm'); }
function getContextMenuEl() { return document.getElementById('nodeContextMenu'); }

function buildRoleFieldsHTML(existingRoles = [], focusRoleName = null) {
  if (!state.roleColumns.length) return '';
  const roleMap = new Map(existingRoles.map(r => [r.name, r.text]));
  return `
    <div class="roles-fieldset">
      <div class="roles-fieldset-title">Role Responsibilities</div>
      ${state.roleColumns.map((role, idx) => {
        const dot = state.roleMeta[role]?.dot || '#687087';
        const isFocused = focusRoleName === role;
        return `
          <div class="field-group${isFocused ? ' role-focused' : ''}">
            <label class="field-label" for="roleField_${idx}">
              <span class="role-dot" style="background:${dot}"></span>${escapeHTML(role)}
            </label>
            <textarea id="roleField_${idx}" class="field-textarea" data-role-field="${escapeHTML(role)}" placeholder="Responsibility for ${escapeHTML(role)} (leave blank if not involved)">${escapeHTML(roleMap.get(role) || '')}</textarea>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function readRoleFields(form) {
  const roles = [];
  form.querySelectorAll('[data-role-field]').forEach(el => {
    const text = el.value.trim();
    if (text) roles.push({ name: el.dataset.roleField, text });
  });
  return roles;
}

export function isModalOpen() {
  return getModalBackdrop().classList.contains('open');
}

export function closeModal() {
  getModalBackdrop().classList.remove('open');
  modalSubmitHandler = null;
}

export function openModal({ title, bodyHTML, submitLabel = 'Save', submitClass = 'btn-primary', onSubmit, focusSelector = null, afterRender = null }) {
  closeContextMenu();
  const modalBackdrop = getModalBackdrop();
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHTML;
  document.getElementById('modalFooter').innerHTML = `
    <button type="button" class="btn-secondary" id="modalCancelBtn">Cancel</button>
    <button type="submit" class="${submitClass}" id="modalSubmitBtn">${escapeHTML(submitLabel)}</button>
  `;
  modalSubmitHandler = onSubmit;
  modalBackdrop.classList.add('open');
  document.getElementById('modalCancelBtn').onclick = closeModal;
  if (afterRender) afterRender();
  const focusEl = focusSelector ? modalBackdrop.querySelector(focusSelector) : modalBackdrop.querySelector('input, textarea');
  if (focusEl) {
    focusEl.focus();
    if (focusEl.select && focusEl.tagName === 'INPUT') focusEl.select();
    focusEl.scrollIntoView({ block: 'nearest' });
  }
}

export function openConfirmModal({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openModal({
    title,
    bodyHTML: `<div class="field-hint" style="font-size:13.5px; color:#364058;">${escapeHTML(message)}</div>`,
    submitLabel: confirmLabel,
    submitClass: danger ? 'btn-danger' : 'btn-primary',
    onSubmit: () => { closeModal(); onConfirm(); }
  });
}

export function openAddTaskModal() {
  rebuildDerivedState();
  openModal({
    title: 'Add New Task',
    bodyHTML: `
      <div class="field-group">
        <label class="field-label" for="editTaskTitle">Task Title <span class="field-required">*</span></label>
        <input id="editTaskTitle" class="field-input" type="text" placeholder="e.g., Mid-Semester Exam" required />
      </div>
      <div class="field-group">
        <label class="field-label" for="editSubTitle">First Sub-Task <span class="field-required">*</span></label>
        <input id="editSubTitle" class="field-input" type="text" placeholder="e.g., Finalize Dates" required />
      </div>
      <div class="field-group">
        <label class="field-label" for="editTiming">When to do</label>
        <input id="editTiming" class="field-input" type="text" list="timingSuggestions" placeholder="e.g., Beginning of Sem" />
      </div>
      ${buildRoleFieldsHTML([])}
    `,
    submitLabel: 'Add Task',
    focusSelector: '#editTaskTitle',
    onSubmit: form => {
      const taskTitle = form.querySelector('#editTaskTitle').value.trim();
      const subTitle = form.querySelector('#editSubTitle').value.trim();
      const timing = form.querySelector('#editTiming').value.trim();
      if (!taskTitle) { showToast('Task title is required'); form.querySelector('#editTaskTitle').focus(); return; }
      if (!subTitle) { showToast('Sub-task title is required'); form.querySelector('#editSubTitle').focus(); return; }
      const newSub = { title: subTitle, timing, roles: readRoleFields(form) };
      pushUndoSnapshot(`Add task "${taskTitle}"`);
      const newTaskIdx = state.tasks.length;
      state.tasks.push({
        no: '',
        title: taskTitle,
        subtasks: [newSub],
        color: TASK_PALETTE[newTaskIdx % TASK_PALETTE.length]
      });
      state.rootExpanded = true;
      state.expanded.add(newTaskIdx);
      if (newSub.roles.length) state.expandedSubtasks.add(`${newTaskIdx}:0`);
      closeModal();
      refreshAfterEdit({ ensureVisibleSub: newSub });
      showToast(`Added task "${taskTitle}"`);
    }
  });
}

export function openEditTaskModal(taskIdx) {
  const t = state.tasks[taskIdx];
  if (!t) return;
  openModal({
    title: 'Edit Task',
    bodyHTML: `
      <div class="field-group">
        <label class="field-label" for="editTaskTitle">Task Title <span class="field-required">*</span></label>
        <input id="editTaskTitle" class="field-input" type="text" value="${escapeHTML(t.title)}" required />
      </div>
    `,
    submitLabel: 'Apply Changes',
    focusSelector: '#editTaskTitle',
    onSubmit: form => {
      const title = form.querySelector('#editTaskTitle').value.trim();
      if (!title) { showToast('Task title is required'); form.querySelector('#editTaskTitle').focus(); return; }
      if (title !== t.title) {
        pushUndoSnapshot(`Edit task "${t.title}"`);
        t.title = title;
        refreshAfterEdit();
        showToast(`Updated task "${title}"`);
      }
      closeModal();
    }
  });
}

export function openAddSubtaskModal(taskIdx) {
  const t = state.tasks[taskIdx];
  if (!t) return;
  rebuildDerivedState();
  openModal({
    title: 'Add Sub-Task',
    bodyHTML: `
      <div class="modal-context-pill"><span class="modal-context-dot" style="background:${t.color}"></span>Task: ${escapeHTML(t.title)}</div>
      <div class="field-group">
        <label class="field-label" for="editSubTitle">Sub-Task Title <span class="field-required">*</span></label>
        <input id="editSubTitle" class="field-input" type="text" placeholder="e.g., Prepare Seating Plan" required />
      </div>
      <div class="field-group">
        <label class="field-label" for="editTiming">When to do</label>
        <input id="editTiming" class="field-input" type="text" list="timingSuggestions" placeholder="e.g., 1 week before the exam" />
      </div>
      ${buildRoleFieldsHTML([])}
    `,
    submitLabel: 'Add Sub-Task',
    focusSelector: '#editSubTitle',
    onSubmit: form => {
      const subTitle = form.querySelector('#editSubTitle').value.trim();
      const timing = form.querySelector('#editTiming').value.trim();
      if (!subTitle) { showToast('Sub-task title is required'); form.querySelector('#editSubTitle').focus(); return; }
      const newSub = { title: subTitle, timing, roles: readRoleFields(form) };
      pushUndoSnapshot(`Add sub-task "${subTitle}"`);
      const newSubIdx = t.subtasks.length;
      t.subtasks.push(newSub);
      state.rootExpanded = true;
      state.expanded.add(taskIdx);
      if (newSub.roles.length) state.expandedSubtasks.add(`${taskIdx}:${newSubIdx}`);
      closeModal();
      refreshAfterEdit({ ensureVisibleSub: newSub });
      showToast(`Added sub-task "${subTitle}"`);
    }
  });
}

export function openEditSubtaskModal(taskIdx, subIdx, focusRoleName = null) {
  const t = state.tasks[taskIdx];
  const s = t?.subtasks[subIdx];
  if (!t || !s) return;
  rebuildDerivedState();
  const focusRoleIdx = focusRoleName ? state.roleColumns.indexOf(focusRoleName) : -1;
  openModal({
    title: focusRoleName ? `Edit ${focusRoleName} & Sub-Task` : 'Edit Sub-Task',
    bodyHTML: `
      <div class="modal-context-pill"><span class="modal-context-dot" style="background:${t.color}"></span>Task: ${escapeHTML(t.title)}</div>
      <div class="field-group">
        <label class="field-label" for="editSubTitle">Sub-Task Title <span class="field-required">*</span></label>
        <input id="editSubTitle" class="field-input" type="text" value="${escapeHTML(s.title)}" required />
      </div>
      <div class="field-group">
        <label class="field-label" for="editTiming">When to do</label>
        <input id="editTiming" class="field-input" type="text" list="timingSuggestions" value="${escapeHTML(s.timing || '')}" placeholder="e.g., Beginning of Sem" />
      </div>
      ${buildRoleFieldsHTML(s.roles, focusRoleName)}
    `,
    submitLabel: 'Apply Changes',
    focusSelector: focusRoleIdx >= 0 ? `#roleField_${focusRoleIdx}` : '#editSubTitle',
    onSubmit: form => {
      const subTitle = form.querySelector('#editSubTitle').value.trim();
      const timing = form.querySelector('#editTiming').value.trim();
      if (!subTitle) { showToast('Sub-task title is required'); form.querySelector('#editSubTitle').focus(); return; }
      pushUndoSnapshot(`Edit "${s.title}"`);
      s.title = subTitle;
      s.timing = timing;
      s.roles = readRoleFields(form);
      closeModal();
      refreshAfterEdit();
      showToast(`Updated "${subTitle}"`);
    }
  });
}

function makeUniqueCopyTitle(originalTitle, existingTitles) {
  const base = String(originalTitle || '').trim().replace(/\s+\(Copy(?:\s+\d+)?\)$/i, '') || 'Untitled';
  const taken = new Set(existingTitles.map(t => String(t || '').trim().toLowerCase()));
  const first = `${base} (Copy)`;
  if (!taken.has(first.toLowerCase())) return first;
  let n = 2;
  while (taken.has(`${base} (Copy ${n})`.toLowerCase())) n++;
  return `${base} (Copy ${n})`;
}

export function cloneTaskAt(taskIdx) {
  const orig = state.tasks[taskIdx];
  if (!orig) return;
  const copyTitle = makeUniqueCopyTitle(orig.title, state.tasks.map(t => t.title));
  const insertIdx = taskIdx + 1;
  const nextNeighborColor = state.tasks[insertIdx]?.color;
  const color = TASK_PALETTE.find(c => c !== orig.color && c !== nextNeighborColor) || TASK_PALETTE[insertIdx % TASK_PALETTE.length];
  const clonedTask = {
    no: '',
    title: copyTitle,
    color,
    subtasks: orig.subtasks.map(s => ({
      title: s.title,
      timing: s.timing || '',
      roles: s.roles.map(r => ({ name: r.name, text: r.text }))
    }))
  };
  pushUndoSnapshot(`Duplicate task "${orig.title}"`);
  state.tasks.splice(insertIdx, 0, clonedTask);

  const origExpanded = state.expanded.has(taskIdx);
  const nextExpanded = new Set();
  state.expanded.forEach(idx => {
    if (idx < insertIdx) nextExpanded.add(idx);
    else nextExpanded.add(idx + 1);
  });
  if (origExpanded) nextExpanded.add(insertIdx);
  state.expanded = nextExpanded;

  const nextSubs = new Set();
  state.expandedSubtasks.forEach(key => {
    const [ti, si] = key.split(':').map(Number);
    if (ti < insertIdx) nextSubs.add(`${ti}:${si}`);
    else nextSubs.add(`${ti + 1}:${si}`);
    if (ti === taskIdx) nextSubs.add(`${insertIdx}:${si}`);
  });
  state.expandedSubtasks = nextSubs;
  state.rootExpanded = true;

  refreshAfterEdit();
  showToast(`Duplicated task "${orig.title}" (${clonedTask.subtasks.length} sub-task${clonedTask.subtasks.length === 1 ? '' : 's'})`);
}

export function cloneSubtaskAt(taskIdx, subIdx) {
  const t = state.tasks[taskIdx];
  const orig = t?.subtasks[subIdx];
  if (!t || !orig) return;
  const copyTitle = makeUniqueCopyTitle(orig.title, t.subtasks.map(s => s.title));
  const insertIdx = subIdx + 1;
  const clonedSub = {
    title: copyTitle,
    timing: orig.timing || '',
    roles: orig.roles.map(r => ({ name: r.name, text: r.text }))
  };
  pushUndoSnapshot(`Duplicate sub-task "${orig.title}"`);
  t.subtasks.splice(insertIdx, 0, clonedSub);

  const origSubExpanded = state.expandedSubtasks.has(`${taskIdx}:${subIdx}`);
  const nextSubs = new Set();
  state.expandedSubtasks.forEach(key => {
    const [ti, si] = key.split(':').map(Number);
    if (ti !== taskIdx) nextSubs.add(key);
    else if (si < insertIdx) nextSubs.add(`${ti}:${si}`);
    else nextSubs.add(`${ti}:${si + 1}`);
  });
  if (origSubExpanded) nextSubs.add(`${taskIdx}:${insertIdx}`);
  state.expandedSubtasks = nextSubs;
  state.rootExpanded = true;
  state.expanded.add(taskIdx);

  refreshAfterEdit();
  showToast(`Duplicated sub-task "${orig.title}"`);
}

export function deleteTaskAt(taskIdx) {
  const removed = state.tasks[taskIdx];
  if (!removed) return;
  pushUndoSnapshot(`Delete task "${removed.title}"`);
  state.tasks.splice(taskIdx, 1);
  const nextExpanded = new Set();
  state.expanded.forEach(idx => {
    if (idx < taskIdx) nextExpanded.add(idx);
    else if (idx > taskIdx) nextExpanded.add(idx - 1);
  });
  state.expanded = nextExpanded;
  const nextSubs = new Set();
  state.expandedSubtasks.forEach(key => {
    const [ti, si] = key.split(':').map(Number);
    if (ti < taskIdx) nextSubs.add(`${ti}:${si}`);
    else if (ti > taskIdx) nextSubs.add(`${ti - 1}:${si}`);
  });
  state.expandedSubtasks = nextSubs;
  refreshAfterEdit();
  showToast(`Deleted task "${removed.title}"`);
}

export function deleteSubtaskAt(taskIdx, subIdx) {
  const t = state.tasks[taskIdx];
  const removed = t?.subtasks[subIdx];
  if (!t || !removed) return;
  if (t.subtasks.length <= 1) {
    deleteTaskAt(taskIdx);
    return;
  }
  pushUndoSnapshot(`Delete sub-task "${removed.title}"`);
  t.subtasks.splice(subIdx, 1);
  const nextSubs = new Set();
  state.expandedSubtasks.forEach(key => {
    const [ti, si] = key.split(':').map(Number);
    if (ti !== taskIdx) nextSubs.add(key);
    else if (si < subIdx) nextSubs.add(`${ti}:${si}`);
    else if (si > subIdx) nextSubs.add(`${ti}:${si - 1}`);
  });
  state.expandedSubtasks = nextSubs;
  refreshAfterEdit();
  showToast(`Deleted sub-task "${removed.title}"`);
}

export function openConfirmDeleteTaskModal(taskIdx) {
  const t = state.tasks[taskIdx];
  if (!t) return;
  openConfirmModal({
    title: 'Delete Task',
    message: `Delete task "${t.title}" and its ${t.subtasks.length} sub-task${t.subtasks.length === 1 ? '' : 's'}?`,
    confirmLabel: 'Delete Task',
    danger: true,
    onConfirm: () => deleteTaskAt(taskIdx)
  });
}

export function openConfirmDeleteSubtaskModal(taskIdx, subIdx) {
  const t = state.tasks[taskIdx];
  const s = t?.subtasks[subIdx];
  if (!t || !s) return;
  const isLast = t.subtasks.length <= 1;
  openConfirmModal({
    title: 'Delete Sub-Task',
    message: isLast
      ? `"${s.title}" is the only sub-task under "${t.title}". Deleting it will also remove the parent task.`
      : `Delete sub-task "${s.title}" from "${t.title}"?`,
    confirmLabel: isLast ? 'Delete Sub-Task & Task' : 'Delete Sub-Task',
    danger: true,
    onConfirm: () => deleteSubtaskAt(taskIdx, subIdx)
  });
}

export function clearRoleContent(taskIdx, subIdx, roleName) {
  const s = state.tasks[taskIdx]?.subtasks[subIdx];
  if (!s) return;
  pushUndoSnapshot(`Clear ${roleName}`);
  s.roles = s.roles.filter(r => r.name !== roleName);
  refreshAfterEdit();
  showToast(`Cleared ${roleName} from "${s.title}"`);
}

export function openSaveAsModal() {
  if (!state.tasks.length) {
    showToast('Add at least one task before saving');
    return;
  }
  const baseLabel = state.activePlan.label || 'Course Plan';
  const defaultName = baseLabel.endsWith(' - Copy') ? baseLabel : `${baseLabel} - Copy`;
  const savedPlans = PlanStorage.listSaved();

  openModal({
    title: 'Save As New Plan',
    bodyHTML: `
      <div class="field-group">
        <label class="field-label" for="saveAsName">Plan Name <span class="field-required">*</span></label>
        <input id="saveAsName" class="field-input" type="text" value="${escapeHTML(defaultName)}" placeholder="e.g., CS101 Fall 2026" required />
        <div class="field-hint">Original templates (theory.csv, labs.csv, cs101.csv) are read-only and never modified. Saved plans are stored in your browser under <strong>Saved Plans</strong>.</div>
      </div>
      <div id="saveAsWarning" class="field-warning" style="display:none;"></div>
      <label class="checkbox-row">
        <input type="checkbox" id="saveAsDownloadCsv" />
        <span>Also download as a <code>.csv</code> file</span>
      </label>
    `,
    submitLabel: 'Save As',
    focusSelector: '#saveAsName',
    afterRender: () => {
      const input = document.getElementById('saveAsName');
      const warn = document.getElementById('saveAsWarning');
      const checkName = () => {
        const val = input.value.trim().toLowerCase();
        const existingSaved = savedPlans.find(p => p.name.toLowerCase() === val);
        const matchesTpl = TEMPLATES.find(t => t.label.toLowerCase() === val || t.id.toLowerCase() === val);
        if (existingSaved) {
          warn.style.display = 'block';
          warn.textContent = `A saved plan named "${existingSaved.name}" already exists. Saving will update that saved copy.`;
        } else if (matchesTpl) {
          warn.style.display = 'block';
          warn.textContent = `This will be saved separately under Saved Plans — the original "${matchesTpl.file}" template remains untouched.`;
        } else {
          warn.style.display = 'none';
        }
      };
      input.addEventListener('input', checkName);
      checkName();
    },
    onSubmit: form => {
      const name = form.querySelector('#saveAsName').value.trim();
      if (!name) { showToast('Please enter a plan name'); form.querySelector('#saveAsName').focus(); return; }
      const alsoDownload = form.querySelector('#saveAsDownloadCsv').checked;
      const csvText = serializeToCSV(state.tasks, state.roleColumns);
      const baseTemplateId = state.activePlan.kind === 'template' ? state.activePlan.id : state.activePlan.baseTemplateId;
      const saved = PlanStorage.saveAs({ name, csvText, baseTemplateId });
      state.activePlan = {
        kind: 'saved',
        id: saved.id,
        label: saved.name,
        file: saved.file,
        rootTitle: saved.name,
        baseTemplateId: saved.baseTemplateId,
        csvText: saved.csvText
      };
      state.isDirty = false;
      state.savedSnapshotCSV = csvText;
      populateTemplateSelect();
      updateDirtyUI();
      closeModal();
      if (alsoDownload) PlanStorage.downloadCSV(saved.file, csvText);
      showToast(alsoDownload ? `Saved "${saved.name}" & downloaded ${saved.file}` : `Saved as "${saved.name}"`);
    }
  });
}

export function saveCurrentSavedPlan() {
  if (state.activePlan.kind !== 'saved') {
    openSaveAsModal();
    return;
  }
  const csvText = serializeToCSV(state.tasks, state.roleColumns);
  const updated = PlanStorage.update(state.activePlan.id, { csvText });
  if (!updated) {
    openSaveAsModal();
    return;
  }
  state.activePlan.csvText = updated.csvText;
  state.savedSnapshotCSV = csvText;
  state.isDirty = false;
  updateDirtyUI();
  showToast(`Saved "${state.activePlan.label}"`);
}

export function openRenameSavedPlanModal() {
  if (state.activePlan.kind !== 'saved') return;
  const savedPlans = PlanStorage.listSaved();
  openModal({
    title: 'Rename Saved Plan',
    bodyHTML: `
      <div class="field-group">
        <label class="field-label" for="renamePlanInput">New Plan Name <span class="field-required">*</span></label>
        <input id="renamePlanInput" class="field-input" type="text" value="${escapeHTML(state.activePlan.label)}" required />
        <div class="field-hint">This renames your saved copy in this browser. Original templates remain untouched.</div>
      </div>
      <div id="renamePlanWarning" class="field-warning" style="display:none;"></div>
    `,
    submitLabel: 'Rename',
    focusSelector: '#renamePlanInput',
    afterRender: () => {
      const input = document.getElementById('renamePlanInput');
      const warn = document.getElementById('renamePlanWarning');
      const check = () => {
        const val = input.value.trim().toLowerCase();
        const other = savedPlans.find(p => p.id !== state.activePlan.id && p.name.toLowerCase() === val);
        if (other) {
          warn.style.display = 'block';
          warn.textContent = `Another saved plan named "${other.name}" already exists. Please choose a different name.`;
        } else {
          warn.style.display = 'none';
        }
      };
      input.addEventListener('input', check);
      check();
    },
    onSubmit: form => {
      const newName = form.querySelector('#renamePlanInput').value.trim();
      if (!newName) { showToast('Plan name is required'); form.querySelector('#renamePlanInput').focus(); return; }
      const { plan, error } = PlanStorage.rename(state.activePlan.id, newName);
      if (error) { showToast(error); form.querySelector('#renamePlanInput').focus(); return; }
      state.activePlan.label = plan.name;
      state.activePlan.rootTitle = plan.name;
      state.activePlan.file = plan.file;
      populateTemplateSelect();
      updateDirtyUI();
      closeModal();
      showToast(`Renamed plan to "${plan.name}"`);
    }
  });
}

export function triggerImportCSV() {
  const input = document.getElementById('importCsvInput');
  if (state.isDirty) {
    openConfirmModal({
      title: 'Discard unsaved edits?',
      message: `You have unsaved changes in "${state.activePlan.label}". Discard them and import a CSV file?`,
      confirmLabel: 'Discard & Choose CSV',
      danger: true,
      onConfirm: () => { input.value = ''; input.click(); }
    });
    return;
  }
  input.value = '';
  input.click();
}

export async function handleImportCSVFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseCSV(text);
    if (!parsed.length) throw new Error('CSV file has no data rows.');
    const headers = Object.keys(parsed[0]);
    if (!headers.includes('Task') || !headers.includes('Sub-Task')) {
      throw new Error('CSV must include "Task" and "Sub-Task" columns.');
    }
    const hasTask = parsed.some(r => r.Task && r.Task.trim());
    const hasSub = parsed.some(r => r['Sub-Task'] && r['Sub-Task'].trim());
    if (!hasTask || !hasSub) {
      throw new Error('CSV must contain at least one Task and one Sub-Task.');
    }
    const { plan, renamedWithTimestamp } = PlanStorage.importCSV({ rawFilename: file.name, csvText: text });
    await selectPlan(plan.id, { silent: true, force: true });
    showToast(renamedWithTimestamp
      ? `Imported as "${plan.name}" (timestamp added)`
      : `Imported "${plan.name}"`);
  } catch (err) {
    showToast(`Import failed: ${err.message || 'Invalid CSV'}`);
  }
}

export function discardUnsavedEdits() {
  if (!state.isDirty) return;
  openConfirmModal({
    title: 'Discard unsaved edits?',
    message: `Revert "${state.activePlan.label}" back to its last saved state?`,
    confirmLabel: 'Discard Edits',
    danger: true,
    onConfirm: () => selectPlan(state.activePlan.id, { silent: false, force: true })
  });
}

export function openDeleteSavedPlanModal() {
  if (state.activePlan.kind !== 'saved') return;
  const planName = state.activePlan.label;
  const fallbackId = state.activePlan.baseTemplateId || TEMPLATES[0].id;
  openConfirmModal({
    title: 'Delete Saved Plan',
    message: `Permanently delete saved plan "${planName}" from this browser?`,
    confirmLabel: 'Delete Plan',
    danger: true,
    onConfirm: () => {
      PlanStorage.remove(state.activePlan.id);
      state.isDirty = false;
      selectPlan(fallbackId, { silent: true, force: true });
      showToast(`Deleted saved plan "${planName}"`);
    }
  });
}

// --- Right-Click Context Menu ---
export function closeContextMenu() {
  getContextMenuEl().classList.remove('open');
}

export function openContextMenu(clientX, clientY, headerText, items) {
  document.getElementById('exportMenu').classList.remove('open');
  const contextMenuEl = getContextMenuEl();
  contextMenuEl.innerHTML = `
    <div class="context-menu-header">${escapeHTML(headerText)}</div>
    ${items.map((item, idx) => {
      if (item.divider) return `<div class="context-menu-divider"></div>`;
      return `<button type="button" class="context-menu-item${item.danger ? ' danger' : ''}" data-ctx-idx="${idx}"><span class="export-item-icon">${item.icon || ''}</span>${escapeHTML(item.label)}</button>`;
    }).join('')}
  `;
  contextMenuEl.querySelectorAll('[data-ctx-idx]').forEach(btn => {
    const item = items[Number(btn.dataset.ctxIdx)];
    btn.onclick = e => {
      e.stopPropagation();
      closeContextMenu();
      item.action();
    };
  });
  contextMenuEl.classList.add('open');
  const pad = 10;
  const rect = contextMenuEl.getBoundingClientRect();
  const left = Math.min(clientX, window.innerWidth - rect.width - pad);
  const top = Math.min(clientY, window.innerHeight - rect.height - pad);
  contextMenuEl.style.left = Math.max(pad, left) + 'px';
  contextMenuEl.style.top = Math.max(pad, top) + 'px';
}

export function openNodeContextMenu(target, clientX, clientY) {
  if (!target) return false;
  const type = target.dataset.nodeType;
  if (type === 'root') {
    openContextMenu(clientX, clientY, state.activePlan?.rootTitle || 'Overview', [
      { icon: '＋', label: 'Add Task', action: openAddTaskModal }
    ]);
    return true;
  } else if (type === 'task') {
    const taskIdx = Number(target.dataset.taskIdx);
    const t = state.tasks[taskIdx];
    if (!t) return false;
    openContextMenu(clientX, clientY, `Task · ${t.title}`, [
      { icon: '✎', label: 'Edit Task', action: () => openEditTaskModal(taskIdx) },
      { icon: '＋', label: 'Add Sub-Task', action: () => openAddSubtaskModal(taskIdx) },
      { icon: '⧉', label: 'Duplicate Task', action: () => cloneTaskAt(taskIdx) },
      { divider: true },
      { icon: '🗑', label: 'Delete Task', danger: true, action: () => openConfirmDeleteTaskModal(taskIdx) }
    ]);
    return true;
  } else if (type === 'subtask') {
    const taskIdx = Number(target.dataset.taskIdx);
    const subIdx = Number(target.dataset.subIdx);
    const s = state.tasks[taskIdx]?.subtasks[subIdx];
    if (!s) return false;
    openContextMenu(clientX, clientY, `Sub-Task · ${s.title}`, [
      { icon: '✎', label: 'Edit Sub-Task & Roles', action: () => openEditSubtaskModal(taskIdx, subIdx) },
      { icon: '⧉', label: 'Duplicate Sub-Task', action: () => cloneSubtaskAt(taskIdx, subIdx) },
      { divider: true },
      { icon: '🗑', label: 'Delete Sub-Task', danger: true, action: () => openConfirmDeleteSubtaskModal(taskIdx, subIdx) }
    ]);
    return true;
  } else if (type === 'role') {
    const taskIdx = Number(target.dataset.taskIdx);
    const subIdx = Number(target.dataset.subIdx);
    const roleName = target.dataset.roleName;
    const s = state.tasks[taskIdx]?.subtasks[subIdx];
    if (!s || !roleName) return false;
    openContextMenu(clientX, clientY, `${roleName} · ${s.title}`, [
      { icon: '✎', label: `Edit ${roleName} & Sub-Task`, action: () => openEditSubtaskModal(taskIdx, subIdx, roleName) },
      { divider: true },
      { icon: '🗑', label: `Clear ${roleName} Content`, danger: true, action: () => clearRoleContent(taskIdx, subIdx, roleName) }
    ]);
    return true;
  }
  return false;
}

export function initModalEvents() {
  const modalForm = getModalForm();
  const modalBackdrop = getModalBackdrop();
  modalForm.onsubmit = e => {
    e.preventDefault();
    if (modalSubmitHandler) modalSubmitHandler(modalForm);
  };
  document.getElementById('modalClose').onclick = closeModal;
  modalBackdrop.addEventListener('mousedown', e => {
    if (e.target === modalBackdrop) closeModal();
  });
  modalBackdrop.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (modalSubmitHandler) modalSubmitHandler(modalForm);
    }
  });
}

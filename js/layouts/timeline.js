import { state } from '../state.js';
import { escapeHTML } from '../utils.js';
import {
  getFilteredEntries,
  getActiveRoleLabel,
  highlight,
  renderRoleContent,
  roleMatchesFilter
} from '../filters.js';
import { copyChecklistToClipboard } from '../export.js';
import { printHandout } from '../print.js';

export function getTimelineGroups() {
  const entries = getFilteredEntries();
  const groupMap = new Map();
  const phaseOrder = [...state.timingPhases, 'Unscheduled'];
  phaseOrder.forEach(p => groupMap.set(p, []));
  entries.forEach(({ t, i, relevant }) => {
    relevant.forEach(s => {
      const phase = s.timing || 'Unscheduled';
      if (!groupMap.has(phase)) groupMap.set(phase, []);
      const roles = s.roles.filter(r => roleMatchesFilter(r.name));
      groupMap.get(phase).push({ task: t, taskIdx: i, sub: s, subIdx: t.subtasks.indexOf(s), roles });
    });
  });
  return [...groupMap.entries()].filter(([, items]) => items.length > 0);
}

export function layoutTimeline() {
  const container = document.getElementById('timelineView');
  const groups = getTimelineGroups();
  const totalSubs = groups.reduce((sum, [, items]) => sum + items.length, 0);
  if (!totalSubs) {
    container.innerHTML = `<div class="tl-empty">No tasks match the current role, timing, or search filter.</div>`;
    return;
  }
  const roleLabel = escapeHTML(getActiveRoleLabel());
  const timingLabel = state.activeTiming === 'All' ? 'All phases' : escapeHTML(state.activeTiming);
  container.innerHTML = `
    <div class="timeline-header">
      <div class="timeline-summary">Showing <strong>${totalSubs}</strong> sub-task${totalSubs === 1 ? '' : 's'} · <strong>${roleLabel}</strong> · <strong>${timingLabel}</strong></div>
      <div style="display:flex; gap:8px; align-items:center;">
        <button class="tool-button" id="tlPrintBtn">🖨 Print / PDF</button>
        <button class="tool-button" id="tlCopyBtn">📋 Copy Checklist</button>
      </div>
    </div>
    <div class="timeline-groups">
      ${groups.map(([phase, items]) => `
        <section class="timeline-group">
          <div class="timeline-phase">
            <span class="timeline-phase-dot"></span>
            <span class="timeline-phase-title">◷ ${escapeHTML(phase)}</span>
            <span class="timeline-phase-count">${items.length} item${items.length === 1 ? '' : 's'}</span>
          </div>
          <div class="timeline-cards">
            ${items.map(({ task, taskIdx, sub, subIdx, roles }) => `
              <article class="tl-card" style="--task-color:${task.color}" data-node-type="subtask" data-task-idx="${taskIdx}" data-sub-idx="${subIdx}">
                <div class="tl-card-top">
                  <span class="tl-task-pill" data-node-type="task" data-task-idx="${taskIdx}"><span class="tl-task-badge" style="background:${task.color}">${escapeHTML(task.no || '•')}</span>${highlight(task.title)}</span>
                </div>
                <div class="tl-sub-title">${highlight(sub.title)}</div>
                <div class="tl-roles-grid">
                  ${roles.map(r => `
                    <div class="tl-role-item" style="--role-color:${state.roleMeta[r.name]?.dot || '#687087'}" data-node-type="role" data-task-idx="${taskIdx}" data-sub-idx="${subIdx}" data-role-name="${escapeHTML(r.name)}">
                      <div class="tl-role-name">${escapeHTML(r.name)}</div>
                      <div class="tl-role-body">${renderRoleContent(r.text)}</div>
                    </div>
                  `).join('')}
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      `).join('')}
    </div>
  `;
  const copyBtn = document.getElementById('tlCopyBtn');
  if (copyBtn) copyBtn.onclick = copyChecklistToClipboard;
  const printBtn = document.getElementById('tlPrintBtn');
  if (printBtn) printBtn.onclick = printHandout;
}

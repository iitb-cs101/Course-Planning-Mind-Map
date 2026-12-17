import { state } from './state.js';
import { escapeHTML, splitRoleItems } from './utils.js';
import { getActiveRoleLabel } from './filters.js';
import { getTimelineGroups } from './layouts/timeline.js';

export function renderPrintHandout() {
  const container = document.getElementById('printHandout');
  const groups = getTimelineGroups();
  const totalSubs = groups.reduce((sum, [, items]) => sum + items.length, 0);
  const title = state.activePlan?.rootTitle || state.activePlan?.label || 'Course';
  const roleLabel = getActiveRoleLabel();
  const timingLabel = state.activeTiming === 'All' ? 'All phases' : state.activeTiming;
  const dateStr = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const roleHeading = state.activeRoles.size > 1 ? 'Roles' : 'Role';
  const filterParts = [`${roleHeading}: ${roleLabel}`, `Phase: ${timingLabel}`];
  if (state.search) filterParts.push(`Search: "${state.search}"`);
  const singleRoleClass = state.activeRoles.size === 1 ? ' single-role' : '';

  const renderPrintRoleBody = text => {
    const items = splitRoleItems(text);
    if (items.length >= 2) return `<ul>${items.map(it => `<li>${escapeHTML(it)}</li>`).join('')}</ul>`;
    return `<div>${escapeHTML(items[0] || '')}</div>`;
  };

  container.innerHTML = `
    <div class="ph-header">
      <div>
        <h1 class="ph-title">${escapeHTML(title)} — Responsibility Handout</h1>
        <div class="ph-sub">${escapeHTML(filterParts.join(' · '))}</div>
      </div>
      <div class="ph-meta">
        <div>${totalSubs} sub-task${totalSubs === 1 ? '' : 's'}</div>
        <div>Printed ${escapeHTML(dateStr)}</div>
      </div>
    </div>
    ${!totalSubs ? `<div class="ph-empty">No tasks match the current filters.</div>` : groups.map(([phase, items]) => `
      <section class="ph-phase">
        <div class="ph-phase-title">◷ ${escapeHTML(phase)} (${items.length})</div>
        ${items.map(({ task, sub, roles }) => `
          <article class="ph-card" style="--task-color:${task.color}">
            <div class="ph-card-task"><span class="ph-task-num" style="background:${task.color}">${escapeHTML(task.no || '•')}</span>${escapeHTML(task.title)}</div>
            <div class="ph-card-sub">${escapeHTML(sub.title)}</div>
            ${roles.length ? `
              <div class="ph-roles${singleRoleClass}">
                ${roles.map(r => `
                  <div class="ph-role" style="--role-color:${state.roleMeta[r.name]?.dot || '#687087'}">
                    <div class="ph-role-name">${escapeHTML(r.name)}</div>
                    <div class="ph-role-body">${renderPrintRoleBody(r.text)}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </article>
        `).join('')}
      </section>
    `).join('')}
  `;
}

export function printHandout() {
  renderPrintHandout();
  window.print();
}

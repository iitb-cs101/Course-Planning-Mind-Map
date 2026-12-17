import { state } from './state.js';
import { escapeHTML, splitRoleItems } from './utils.js';
import { isMobileSidebar, setSidebarOpen } from './viewport.js';
import { layout } from './layouts/index.js';

export function highlight(text) {
  const safe = escapeHTML(text);
  if (!state.search) return safe;
  const re = new RegExp(`(${state.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
  return safe.replace(re, '<mark>$1</mark>');
}

export function renderRoleContent(text) {
  const items = splitRoleItems(text);
  if (items.length >= 2) {
    return `<ul class="role-card-list">${items.map(item => `<li>${highlight(item)}</li>`).join('')}</ul>`;
  }
  return `<div>${highlight(items[0] || '')}</div>`;
}

export function renderRoleDots(roles) {
  if (!roles.length) return '';
  const dots = roles.map(r => `<span class="subtask-role-dot" style="background:${state.roleMeta[r.name]?.dot || '#687087'}" title="${escapeHTML(r.name)}"></span>`).join('');
  return `<div class="subtask-roles"><span class="subtask-role-dots">${dots}</span><span class="subtask-role-count">${roles.length} role${roles.length === 1 ? '' : 's'}</span></div>`;
}

export function roleMatchesFilter(roleName, roleFilter = state.activeRoles) {
  if (roleFilter === 'All') return true;
  if (typeof roleFilter === 'string') return roleName === roleFilter;
  if (!roleFilter || roleFilter.size === 0) return true;
  return roleFilter.has(roleName);
}

export function getActiveRoleLabel({ compact = false } = {}) {
  if (state.activeRoles.size === 0) return 'All roles';
  const ordered = state.roleColumns.filter(r => state.activeRoles.has(r));
  const list = ordered.length ? ordered : [...state.activeRoles];
  if (compact && list.length > 2) return `${list.length} roles`;
  return list.join(', ');
}

export function subMatches(s, task, opts = {}) {
  const roleFilter = opts.role !== undefined ? opts.role : state.activeRoles;
  const timingFilter = opts.timing !== undefined ? opts.timing : state.activeTiming;
  if (timingFilter !== 'All' && (s.timing || 'Unscheduled') !== timingFilter) return false;
  if (state.search) {
    const haystack = [task ? task.title : '', s.title, s.timing, ...s.roles.map(r => r.text)].join(' ').toLowerCase();
    if (!haystack.includes(state.search)) return false;
  }
  if (roleFilter === 'All' || (roleFilter instanceof Set && roleFilter.size === 0)) return true;
  return s.roles.some(r => roleMatchesFilter(r.name, roleFilter));
}

export function getFilteredEntries() {
  return state.tasks
    .map((t, i) => ({ t, i, relevant: t.subtasks.filter(s => subMatches(s, t)) }))
    .filter(e => e.relevant.length > 0);
}

export function roleCounts() {
  const c = { All: 0 };
  c.All = state.tasks.filter(t => t.subtasks.some(s => subMatches(s, t, { role: 'All' }))).length;
  state.roleColumns.forEach(role => {
    c[role] = state.tasks.filter(t => t.subtasks.some(s => subMatches(s, t, { role }))).length;
  });
  return c;
}

export function timingCounts() {
  const c = { All: 0 };
  const allSubs = state.tasks.flatMap(t => t.subtasks.map(s => ({ t, s })));
  c.All = allSubs.filter(({ t, s }) => subMatches(s, t, { timing: 'All' })).length;
  state.timingPhases.forEach(phase => {
    c[phase] = allSubs.filter(({ t, s }) => subMatches(s, t, { timing: phase })).length;
  });
  return c;
}

export function updateFilterBadge() {
  const btn = document.getElementById('toggleSidebar');
  if (!btn) return;
  const hasFilters = state.activeRoles.size > 0 || state.activeTiming !== 'All';
  btn.classList.toggle('has-filters', hasFilters);
}

export function renderRoles() {
  const list = document.getElementById('roleList');
  const c = roleCounts();
  const clearBtn = document.getElementById('clearRolesBtn');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', state.activeRoles.size === 0);
    clearBtn.textContent = state.activeRoles.size > 1 ? `Clear (${state.activeRoles.size})` : 'Clear';
  }
  const allActive = state.activeRoles.size === 0;
  list.innerHTML = Object.keys(state.roleMeta).map(role => {
    if (role === 'All') {
      return `<button class="role-button ${allActive ? 'active' : ''}" data-role="All" aria-pressed="${allActive}"><span class="role-dot" style="background:${state.roleMeta[role].dot}"></span><span class="role-name">All roles</span><span class="role-count">${c.All || 0}</span></button>`;
    }
    const isSelected = state.activeRoles.has(role);
    return `<button class="role-button ${isSelected ? 'active' : ''}" data-role="${escapeHTML(role)}" aria-pressed="${isSelected}" title="Click to toggle ${escapeHTML(role)} (select multiple roles)"><span class="role-check" aria-hidden="true">${isSelected ? '✓' : ''}</span><span class="role-dot" style="background:${state.roleMeta[role].dot}"></span><span class="role-name">${escapeHTML(role)}</span><span class="role-count">${c[role] || 0}</span></button>`;
  }).join('');
  list.querySelectorAll('button').forEach(b => b.onclick = () => {
    const role = b.dataset.role;
    if (role === 'All') {
      state.activeRoles.clear();
    } else {
      if (state.activeRoles.has(role)) state.activeRoles.delete(role);
      else state.activeRoles.add(role);
      if (state.roleColumns.length > 0 && state.activeRoles.size >= state.roleColumns.length) state.activeRoles.clear();
    }
    renderRoles();
    renderTimings();
    layout();
    if (role === 'All' && isMobileSidebar()) setSidebarOpen(false);
  });
  updateFilterBadge();
}

export function renderTimings() {
  const list = document.getElementById('timingList');
  const c = timingCounts();
  const options = ['All', ...state.timingPhases];
  list.innerHTML = options.map(phase => `<button class="timing-button ${phase === state.activeTiming ? 'active' : ''}" data-timing="${escapeHTML(phase)}"><span class="timing-icon">◷</span><span class="timing-label">${phase === 'All' ? 'All phases' : escapeHTML(phase)}</span><span class="role-count">${c[phase] || 0}</span></button>`).join('');
  list.querySelectorAll('button').forEach(b => b.onclick = () => {
    state.activeTiming = b.dataset.timing;
    renderTimings();
    renderRoles();
    layout();
    if (isMobileSidebar()) setSidebarOpen(false);
  });
  updateFilterBadge();
}

export function renderLegend() {
  document.getElementById('taskLegend').innerHTML = state.tasks
    .map(t => `<div class="task-key"><span class="task-key-color" style="background:${t.color}"></span>${escapeHTML(t.title)}</div>`)
    .join('');
}

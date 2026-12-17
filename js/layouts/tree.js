import { state } from '../state.js';
import { escapeHTML } from '../utils.js';
import {
  getFilteredEntries,
  getActiveRoleLabel,
  highlight,
  renderRoleContent,
  renderRoleDots,
  roleMatchesFilter
} from '../filters.js';
import { setZoom } from '../viewport.js';
import {
  updateRootHeader,
  toggleWithAnchor,
  toggleTaskExpanded,
  toggleSubtaskExpanded,
  markNewKeys
} from './common.js';

export function layoutTree() {
  const nodes = document.getElementById('nodes');
  const svg = document.getElementById('connectors');
  nodes.innerHTML = '';
  svg.innerHTML = '';
  const currentKeys = new Set(['root']);
  const shouldAnimate = state.prevRenderedKeys.size > 0;
  let taskTop = 150, maxRight = 1560;
  const entries = getFilteredEntries();
  const isRootOpen = state.rootExpanded || Boolean(state.search);
  updateRootHeader(entries.length, isRootOpen);
  const lineEls = [];

  if (isRootOpen) {
    entries.forEach(({ t, i, relevant }, vi) => {
      const taskKey = `task:${i}`;
      currentKeys.add(taskKey);
      const taskOpen = state.expanded.has(i) || Boolean(state.search);
      const taskY = taskTop;
      const task = document.createElement('div');
      task.className = 'node task-node' + (taskOpen ? '' : ' collapsed') + (shouldAnimate && !state.prevRenderedKeys.has(taskKey) ? ' node-enter' : '');
      task.dataset.nodeKey = taskKey;
      task.dataset.path = `root ${taskKey}`;
      task.dataset.nodeType = 'task';
      task.dataset.taskIdx = String(i);
      task.style.left = '270px';
      task.style.top = taskY + 'px';
      task.style.borderLeft = `5px solid ${t.color}`;
      task.innerHTML = `<div class="task-top"><div class="task-number" style="background:${t.color}">${escapeHTML(t.no || String(vi + 1))}</div><div class="task-copy"><div class="task-title">${highlight(t.title)}</div><div class="task-meta">${relevant.length} sub-task${relevant.length === 1 ? '' : 's'} · ${escapeHTML(getActiveRoleLabel({ compact: true }))}</div></div><span class="chevron">⌄</span></div>`;
      task.onclick = () => toggleWithAnchor(taskKey, () => toggleTaskExpanded(i));
      nodes.appendChild(task);

      lineEls.push({
        root: true,
        x1: 200,
        y1: 0,
        x2: 270,
        y2: taskY + 47,
        from: 'root',
        to: taskKey,
        stroke: t.color,
        isNew: shouldAnimate && !state.prevRenderedKeys.has(taskKey)
      });

      if (taskOpen) {
        let subY = taskY + (relevant.length > 1 ? 0 : 22);
        relevant.forEach(s => {
          const subIndex = t.subtasks.indexOf(s);
          const subKey = `${i}:${subIndex}`;
          const fullSubKey = `sub:${subKey}`;
          currentKeys.add(fullSubKey);
          const subExpanded = state.expandedSubtasks.has(subKey) || Boolean(state.search);
          const matchingRoles = s.roles.filter(r => roleMatchesFilter(r.name));
          const sub = document.createElement('div');
          sub.className = 'node subtask' + (subExpanded ? '' : ' collapsed') + (shouldAnimate && !state.prevRenderedKeys.has(fullSubKey) ? ' node-enter' : '');
          sub.dataset.nodeKey = fullSubKey;
          sub.dataset.path = `root ${taskKey} ${fullSubKey}`;
          sub.dataset.nodeType = 'subtask';
          sub.dataset.taskIdx = String(i);
          sub.dataset.subIdx = String(subIndex);
          sub.style.left = '650px';
          sub.style.top = subY + 'px';
          sub.style.setProperty('--task-color', t.color);
          sub.innerHTML = `<div class="subtask-heading"><div class="subtask-title">${highlight(s.title)}</div><span class="subtask-chevron">⌄</span></div>${s.timing ? `<div class="timing">◷ ${escapeHTML(s.timing)}</div>` : ''}${renderRoleDots(matchingRoles)}`;
          sub.onclick = () => toggleWithAnchor(fullSubKey, () => toggleSubtaskExpanded(i, subIndex));
          nodes.appendChild(sub);

          const subH = sub.offsetHeight || 112;
          let rowHeight = subH;
          lineEls.push({
            x1: 530,
            y1: taskY + 47,
            x2: 650,
            y2: subY + Math.round(subH / 2),
            from: taskKey,
            to: fullSubKey,
            stroke: t.color,
            isNew: shouldAnimate && !state.prevRenderedKeys.has(fullSubKey)
          });

          if (subExpanded) {
            matchingRoles.forEach((r, roleIndex) => {
              const roleKey = `role:${subKey}:${roleIndex}`;
              currentKeys.add(roleKey);
              const card = document.createElement('div');
              card.className = 'node role-card' + (shouldAnimate && !state.prevRenderedKeys.has(roleKey) ? ' node-enter' : '');
              card.dataset.nodeKey = roleKey;
              card.dataset.path = `root ${taskKey} ${fullSubKey} ${roleKey}`;
              card.dataset.nodeType = 'role';
              card.dataset.taskIdx = String(i);
              card.dataset.subIdx = String(subIndex);
              card.dataset.roleName = r.name;
              const cardLeft = 980 + roleIndex * 224;
              card.style.left = `${cardLeft}px`;
              card.style.top = subY + 'px';
              const rColor = state.roleMeta[r.name]?.dot || '#687087';
              card.style.setProperty('--role-color', rColor);
              card.innerHTML = `<div class="role-card-name">${escapeHTML(r.name)}</div><div class="role-card-content">${renderRoleContent(r.text)}</div>`;
              nodes.appendChild(card);
              rowHeight = Math.max(rowHeight, card.offsetHeight || 98);
              maxRight = Math.max(maxRight, cardLeft + 240);
              lineEls.push({
                x1: 940,
                y1: subY + Math.round(subH / 2),
                x2: cardLeft,
                y2: subY + Math.round((card.offsetHeight || 98) / 2),
                from: fullSubKey,
                to: roleKey,
                stroke: rColor,
                isNew: shouldAnimate && !state.prevRenderedKeys.has(roleKey)
              });
            });
          }
          subY += rowHeight + 28;
        });
        taskTop = Math.max(taskTop + 110, subY + 24);
      } else {
        taskTop += 114;
      }
    });
  }

  const root = document.querySelector('.root');
  const rootY = Math.max(180, Math.min(taskTop / 2 - 60, 420));
  root.style.left = '30px';
  root.style.top = rootY + 'px';

  lineEls.forEach(l => {
    const x1 = l.x1, y1 = l.root ? rootY + 56 : l.y1;
    const x2 = l.x2, y2 = l.y2;
    const mx = x1 + (x2 - x1) * 0.45;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', l.stroke || '#ccd3e2');
    path.setAttribute('stroke-opacity', '0.45');
    path.setAttribute('stroke-width', '1.8');
    path.classList.add('connector');
    if (l.isNew) path.classList.add('edge-enter');
    path.dataset.from = l.from;
    path.dataset.to = l.to;
    svg.appendChild(path);
  });

  const emptyEl = document.getElementById('empty');
  emptyEl.style.left = '270px';
  emptyEl.style.top = '290px';
  emptyEl.style.display = entries.length ? 'none' : 'block';
  state.canvasHeight = Math.max(650, taskTop + 80);
  state.canvasWidth = Math.max(1180, maxRight);
  const canvas = document.getElementById('canvas');
  canvas.style.height = state.canvasHeight + 'px';
  canvas.style.width = state.canvasWidth + 'px';
  svg.setAttribute('width', state.canvasWidth);
  svg.setAttribute('height', state.canvasHeight);
  markNewKeys(currentKeys);
  setZoom(state.zoom);
}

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

export function radialHalf(w, h, theta) {
  return Math.min(
    w / (2 * Math.max(Math.abs(Math.cos(theta)), 0.01)),
    h / (2 * Math.max(Math.abs(Math.sin(theta)), 0.01))
  );
}

export function minRingRadius(items, pad, wrap) {
  if (items.length < 2) return 0;
  let maxR = 0;
  const n = items.length;
  for (let k = 0; k < n; k++) {
    const maxStep = Math.min(2, n - 1);
    for (let step = 1; step <= maxStep; step++) {
      if (!wrap && k + step >= n) continue;
      const a = items[k], b = items[(k + step) % n];
      let delta = b.angle - a.angle;
      if (delta <= 0) delta += Math.PI * 2;
      if (delta >= Math.PI) continue;
      const mid = a.angle + delta / 2;
      const wNeed = (a.w + b.w) / 2 + pad;
      const hNeed = (a.h + b.h) / 2 + pad;
      const dNeed = Math.min(
        wNeed / Math.max(Math.abs(Math.sin(mid)), 0.01),
        hNeed / Math.max(Math.abs(Math.cos(mid)), 0.01)
      );
      const rNeed = dNeed / (2 * Math.sin(delta / 2));
      if (rNeed > maxR) maxR = rNeed;
    }
  }
  return maxR;
}

export function layoutRadial() {
  const nodes = document.getElementById('nodes');
  const svg = document.getElementById('connectors');
  const root = document.querySelector('.root');
  const emptyEl = document.getElementById('empty');
  nodes.innerHTML = '';
  svg.innerHTML = '';
  const currentKeys = new Set(['root']);
  const shouldAnimate = state.prevRenderedKeys.size > 0;

  const entries = getFilteredEntries();
  const isRootOpen = state.rootExpanded || Boolean(state.search);
  updateRootHeader(entries.length, isRootOpen);

  if (!entries.length || !isRootOpen) {
    state.canvasWidth = 960;
    state.canvasHeight = 650;
    const canvas = document.getElementById('canvas');
    canvas.style.width = state.canvasWidth + 'px';
    canvas.style.height = state.canvasHeight + 'px';
    svg.setAttribute('width', state.canvasWidth);
    svg.setAttribute('height', state.canvasHeight);
    const rw = root.offsetWidth || 158, rh = root.offsetHeight || 158;
    root.style.left = Math.round(state.canvasWidth / 2 - rw / 2) + 'px';
    root.style.top = Math.round(state.canvasHeight / 2 - rh / 2 - (entries.length ? 0 : 40)) + 'px';
    if (!entries.length) {
      emptyEl.style.left = (state.canvasWidth / 2 - 140) + 'px';
      emptyEl.style.top = (state.canvasHeight / 2 + rh / 2) + 'px';
      emptyEl.style.display = 'block';
    } else {
      emptyEl.style.display = 'none';
    }
    markNewKeys(currentKeys);
    setZoom(state.zoom);
    return;
  }

  emptyEl.style.display = 'none';

  // Pass 1: create nodes and measure unscaled dimensions
  const taskItems = [], allSubs = [], allRoles = [];
  entries.forEach(({ t, i, relevant }, vi) => {
    const taskKey = `task:${i}`;
    currentKeys.add(taskKey);
    const taskOpen = state.expanded.has(i) || Boolean(state.search);
    const taskEl = document.createElement('div');
    taskEl.className = 'node task-node' + (taskOpen ? '' : ' collapsed') + (shouldAnimate && !state.prevRenderedKeys.has(taskKey) ? ' node-enter' : '');
    taskEl.dataset.nodeKey = taskKey;
    taskEl.dataset.path = `root ${taskKey}`;
    taskEl.dataset.nodeType = 'task';
    taskEl.dataset.taskIdx = String(i);
    taskEl.style.borderLeft = `5px solid ${t.color}`;
    taskEl.innerHTML = `<div class="task-top"><div class="task-number" style="background:${t.color}">${escapeHTML(t.no || String(vi + 1))}</div><div class="task-copy"><div class="task-title">${highlight(t.title)}</div><div class="task-meta">${relevant.length} sub-task${relevant.length === 1 ? '' : 's'} · ${escapeHTML(getActiveRoleLabel({ compact: true }))}</div></div><span class="chevron">⌄</span></div>`;
    taskEl.onclick = () => toggleWithAnchor(taskKey, () => toggleTaskExpanded(i));
    nodes.appendChild(taskEl);

    const subItems = [];
    if (taskOpen) {
      relevant.forEach(s => {
        const subIndex = t.subtasks.indexOf(s);
        const subKey = `${i}:${subIndex}`;
        const fullSubKey = `sub:${subKey}`;
        currentKeys.add(fullSubKey);
        const subExpanded = state.expandedSubtasks.has(subKey) || Boolean(state.search);
        const matchingRoles = s.roles.filter(r => roleMatchesFilter(r.name));
        const subEl = document.createElement('div');
        subEl.className = 'node subtask' + (subExpanded ? '' : ' collapsed') + (shouldAnimate && !state.prevRenderedKeys.has(fullSubKey) ? ' node-enter' : '');
        subEl.dataset.nodeKey = fullSubKey;
        subEl.dataset.path = `root ${taskKey} ${fullSubKey}`;
        subEl.dataset.nodeType = 'subtask';
        subEl.dataset.taskIdx = String(i);
        subEl.dataset.subIdx = String(subIndex);
        subEl.style.setProperty('--task-color', t.color);
        subEl.innerHTML = `<div class="subtask-heading"><div class="subtask-title">${highlight(s.title)}</div><span class="subtask-chevron">⌄</span></div>${s.timing ? `<div class="timing">◷ ${escapeHTML(s.timing)}</div>` : ''}${renderRoleDots(matchingRoles)}`;
        subEl.onclick = () => toggleWithAnchor(fullSubKey, () => toggleSubtaskExpanded(i, subIndex));
        nodes.appendChild(subEl);

        const roleItems = [];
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
            const rColor = state.roleMeta[r.name]?.dot || '#687087';
            card.style.setProperty('--role-color', rColor);
            card.innerHTML = `<div class="role-card-name">${escapeHTML(r.name)}</div><div class="role-card-content">${renderRoleContent(r.text)}</div>`;
            nodes.appendChild(card);
            const roleItem = {
              el: card,
              key: roleKey,
              isNew: shouldAnimate && !state.prevRenderedKeys.has(roleKey),
              w: card.offsetWidth || 210,
              h: card.offsetHeight || 96,
              color: rColor
            };
            roleItems.push(roleItem);
            allRoles.push(roleItem);
          });
        }
        const subItem = {
          el: subEl,
          key: fullSubKey,
          isNew: shouldAnimate && !state.prevRenderedKeys.has(fullSubKey),
          w: subEl.offsetWidth || 248,
          h: subEl.offsetHeight || 98,
          color: t.color,
          roleItems,
          weight: Math.max(1.5, roleItems.length)
        };
        subItems.push(subItem);
        allSubs.push(subItem);
      });
    }
    const weight = subItems.length ? subItems.reduce((sum, s) => sum + s.weight, 0) : 2;
    taskItems.push({
      el: taskEl,
      key: taskKey,
      isNew: shouldAnimate && !state.prevRenderedKeys.has(taskKey),
      w: taskEl.offsetWidth || 245,
      h: taskEl.offsetHeight || 90,
      color: t.color,
      subItems,
      weight
    });
  });

  // Pass 2: assign angular sectors
  const isFullCircle = taskItems.length >= 2;
  const assignSubtree = (taskItem, spanStart, spanSize) => {
    const subs = taskItem.subItems;
    if (!subs.length) return;
    const totalSubWeight = subs.reduce((a, s) => a + s.weight, 0);
    let cursor = spanStart;
    subs.forEach(s => {
      const slice = spanSize * (s.weight / totalSubWeight);
      s.angle = cursor + slice / 2;
      if (s.roleItems.length) {
        const rCount = s.roleItems.length;
        const rSpan = subs.length === 1 && !isFullCircle ? Math.min(Math.PI * 0.75, Math.max(slice, rCount * 0.32)) : slice;
        const rStart = s.angle - rSpan / 2;
        s.roleItems.forEach((r, idx) => {
          r.angle = rStart + rSpan * ((idx + 0.5) / rCount);
        });
      }
      cursor += slice;
    });
  };

  if (!isFullCircle) {
    const only = taskItems[0];
    only.angle = -Math.PI / 2;
    if (only.subItems.length === 1) {
      assignSubtree(only, -Math.PI / 2, 0.001);
      only.subItems[0].angle = -Math.PI / 2;
    } else if (only.subItems.length > 1) {
      const fanSpan = Math.min(Math.PI * 1.38, Math.max(Math.PI * 0.58, only.weight * 0.25));
      assignSubtree(only, only.angle - fanSpan / 2, fanSpan);
    }
  } else {
    const totalWeight = taskItems.reduce((a, t) => a + t.weight, 0);
    let cursor = -Math.PI / 2;
    taskItems.forEach(t => {
      const slice = Math.PI * 2 * (t.weight / totalWeight);
      t.angle = cursor + slice / 2;
      assignSubtree(t, cursor, slice);
      cursor += slice;
    });
  }

  // Pass 3: compute collision-free concentric ring radii
  const rootW = root.offsetWidth || 158, rootH = root.offsetHeight || 158;
  const rootR = Math.max(rootW, rootH) / 2;
  const maxTaskRadial = Math.max(...taskItems.map(n => radialHalf(n.w, n.h, n.angle)));
  const rTask = Math.max(205, rootR + maxTaskRadial + 64, minRingRadius(taskItems, 28, isFullCircle));

  let rSub = rTask;
  if (allSubs.length) {
    const maxSubRadial = Math.max(...allSubs.map(n => radialHalf(n.w, n.h, n.angle)));
    rSub = Math.max(rTask + maxTaskRadial + maxSubRadial + 76, minRingRadius(allSubs, 26, isFullCircle));
  }

  let rRole = rSub;
  if (allRoles.length) {
    const maxSubRadial = allSubs.length ? Math.max(...allSubs.map(n => radialHalf(n.w, n.h, n.angle))) : 60;
    const maxRoleRadial = Math.max(...allRoles.map(n => radialHalf(n.w, n.h, n.angle)));
    rRole = Math.max(rSub + maxSubRadial + maxRoleRadial + 76, minRingRadius(allRoles, 22, isFullCircle));
  }

  const placed = [{ el: root, x: 0, y: 0, w: rootW, h: rootH }];
  taskItems.forEach(t => {
    t.x = rTask * Math.cos(t.angle);
    t.y = rTask * Math.sin(t.angle);
    placed.push(t);
    t.subItems.forEach(s => {
      s.x = rSub * Math.cos(s.angle);
      s.y = rSub * Math.sin(s.angle);
      placed.push(s);
      s.roleItems.forEach(r => {
        r.x = rRole * Math.cos(r.angle);
        r.y = rRole * Math.sin(r.angle);
        placed.push(r);
      });
    });
  });

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  placed.forEach(p => {
    minX = Math.min(minX, p.x - p.w / 2);
    maxX = Math.max(maxX, p.x + p.w / 2);
    minY = Math.min(minY, p.y - p.h / 2);
    maxY = Math.max(maxY, p.y + p.h / 2);
  });

  const MARGIN = 90;
  const contentW = maxX - minX + MARGIN * 2, contentH = maxY - minY + MARGIN * 2;
  state.canvasWidth = Math.max(960, Math.ceil(contentW));
  state.canvasHeight = Math.max(650, Math.ceil(contentH));
  const cx = -minX + MARGIN + (state.canvasWidth - contentW) / 2;
  const cy = -minY + MARGIN + (state.canvasHeight - contentH) / 2;

  placed.forEach(p => {
    p.el.style.left = Math.round(cx + p.x - p.w / 2) + 'px';
    p.el.style.top = Math.round(cy + p.y - p.h / 2) + 'px';
  });

  // Subtle concentric guide rings
  const ringRadii = [rTask];
  if (allSubs.length) ringRadii.push(rSub);
  if (allRoles.length) ringRadii.push(rRole);
  ringRadii.forEach(r => {
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', cx);
    circle.setAttribute('cy', cy);
    circle.setAttribute('r', r);
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', '#e3e7f0');
    circle.setAttribute('stroke-width', '1');
    circle.setAttribute('stroke-dasharray', '4 6');
    svg.appendChild(circle);
  });

  // Smooth radial connectors
  const addRadialCurve = (x1, y1, a1, r1, x2, y2, a2, r2, stroke, width, opacity, fromKey, toKey, isNew) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    if (r1 === 0) {
      path.setAttribute('d', `M ${cx + x1} ${cy + y1} L ${cx + x2} ${cy + y2}`);
    } else {
      const rMid = (r1 + r2) / 2;
      const cp1x = cx + rMid * Math.cos(a1), cp1y = cy + rMid * Math.sin(a1);
      const cp2x = cx + rMid * Math.cos(a2), cp2y = cy + rMid * Math.sin(a2);
      path.setAttribute('d', `M ${cx + x1} ${cy + y1} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${cx + x2} ${cy + y2}`);
    }
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', width);
    path.setAttribute('stroke-opacity', opacity);
    path.classList.add('connector');
    if (isNew) path.classList.add('edge-enter');
    path.dataset.from = fromKey;
    path.dataset.to = toKey;
    svg.appendChild(path);
  };

  taskItems.forEach(t => {
    addRadialCurve(0, 0, t.angle, 0, t.x, t.y, t.angle, rTask, t.color, '2.2', '0.55', 'root', t.key, t.isNew);
    t.subItems.forEach(s => {
      addRadialCurve(t.x, t.y, t.angle, rTask, s.x, s.y, s.angle, rSub, t.color, '1.8', '0.45', t.key, s.key, s.isNew);
      s.roleItems.forEach(r => {
        addRadialCurve(s.x, s.y, s.angle, rSub, r.x, r.y, r.angle, rRole, r.color, '1.6', '0.45', s.key, r.key, r.isNew);
      });
    });
  });

  const canvas = document.getElementById('canvas');
  canvas.style.width = state.canvasWidth + 'px';
  canvas.style.height = state.canvasHeight + 'px';
  svg.setAttribute('width', state.canvasWidth);
  svg.setAttribute('height', state.canvasHeight);
  markNewKeys(currentKeys);
  setZoom(state.zoom);
}

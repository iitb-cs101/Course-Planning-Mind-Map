import { state } from '../state.js';
import { layout } from './index.js';

export function attachHoverHighlighting() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const canvas = document.getElementById('canvas');
  const allNodes = [...canvas.querySelectorAll('.node')];
  const allEdges = [...canvas.querySelectorAll('path.connector')];
  const clearHover = () => {
    canvas.classList.remove('has-hover');
    allNodes.forEach(n => n.classList.remove('path-active'));
    allEdges.forEach(e => e.classList.remove('path-active'));
  };
  allNodes.forEach(node => {
    node.onmouseenter = () => {
      const key = node.dataset.nodeKey;
      if (!key || key === 'root') { clearHover(); return; }
      const ancestors = new Set((node.dataset.path || '').split(' ').filter(Boolean));
      const active = new Set(ancestors);
      allNodes.forEach(other => {
        const parts = (other.dataset.path || '').split(' ');
        if (parts.includes(key)) active.add(other.dataset.nodeKey);
      });
      canvas.classList.add('has-hover');
      allNodes.forEach(n => n.classList.toggle('path-active', active.has(n.dataset.nodeKey)));
      allEdges.forEach(e => e.classList.toggle('path-active', active.has(e.dataset.from) && active.has(e.dataset.to)));
    };
    node.onmouseleave = clearHover;
  });
  canvas.onmouseleave = clearHover;
}

export function toggleWithAnchor(anchorKey, mutateFn) {
  const vp = document.getElementById('viewport');
  const vpRect = vp.getBoundingClientRect();
  const beforeEl = document.querySelector(`[data-node-key="${anchorKey}"]`);
  let prevScreenX = null, prevScreenY = null;
  if (beforeEl) {
    const r1 = beforeEl.getBoundingClientRect();
    prevScreenX = r1.left + r1.width / 2 - vpRect.left;
    prevScreenY = r1.top + r1.height / 2 - vpRect.top;
  }
  mutateFn();
  layout();

  const afterEl = document.querySelector(`[data-node-key="${anchorKey}"]`);
  if (prevScreenX !== null && afterEl) {
    const r2 = afterEl.getBoundingClientRect();
    const curScreenX = r2.left + r2.width / 2 - vpRect.left;
    const curScreenY = r2.top + r2.height / 2 - vpRect.top;
    vp.scrollLeft += Math.round(curScreenX - prevScreenX);
    vp.scrollTop += Math.round(curScreenY - prevScreenY);
  }

  // Gently pan newly revealed children into view while keeping clicked node visible
  const entered = [...document.querySelectorAll('#nodes .node-enter')];
  if (entered.length && afterEl) {
    const pad = 28;
    const vr = vp.getBoundingClientRect();
    const ar = afterEl.getBoundingClientRect();
    let minL = ar.left, maxR = ar.right, minT = ar.top, maxB = ar.bottom;
    entered.forEach(el => {
      const r = el.getBoundingClientRect();
      minL = Math.min(minL, r.left); maxR = Math.max(maxR, r.right);
      minT = Math.min(minT, r.top); maxB = Math.max(maxB, r.bottom);
    });
    let dx = 0, dy = 0;
    if (maxR > vr.right - pad) dx = maxR - (vr.right - pad);
    if (minL - dx < vr.left + pad) dx = minL - (vr.left + pad);
    if (maxB > vr.bottom - pad) dy = maxB - (vr.bottom - pad);
    if (minT - dy < vr.top + pad) dy = minT - (vr.top + pad);
    // Keep anchor node inside viewport bounds
    if (ar.left - dx < vr.left + pad) dx = ar.left - (vr.left + pad);
    if (ar.right - dx > vr.right - pad) dx = ar.right - (vr.right - pad);
    if (ar.top - dy < vr.top + pad) dy = ar.top - (vr.top + pad);
    if (ar.bottom - dy > vr.bottom - pad) dy = ar.bottom - (vr.bottom - pad);
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      vp.scrollBy({ left: Math.round(dx), top: Math.round(dy), behavior: 'smooth' });
    }
  }
}

export function updateRootHeader(taskCount, isRootOpen) {
  const root = document.querySelector('.root');
  root.classList.toggle('collapsed', !isRootOpen);
  const meta = document.getElementById('rootMeta');
  meta.innerHTML = `<span>${taskCount} task${taskCount === 1 ? '' : 's'}</span><span class="root-chevron">⌄</span>`;
}

export function syncModeUI() {
  const isTimeline = state.layoutMode === 'timeline';
  document.getElementById('canvasSizer').style.display = isTimeline ? 'none' : 'block';
  document.getElementById('timelineView').classList.toggle('active', isTimeline);
  document.getElementById('viewport').classList.toggle('timeline-active', isTimeline);
  document.getElementById('zoomControls').classList.toggle('hidden', isTimeline);
  document.getElementById('expandAll').classList.toggle('hidden', isTimeline);
  document.getElementById('collapseAll').classList.toggle('hidden', isTimeline);
  document.getElementById('viewOptionsSection').classList.toggle('hidden', isTimeline);
}

export function toggleTaskExpanded(taskIdx) {
  if (state.expanded.has(taskIdx)) {
    state.expanded.delete(taskIdx);
    if (state.autoCollapse) {
      for (const key of [...state.expandedSubtasks]) {
        if (key.startsWith(`${taskIdx}:`)) state.expandedSubtasks.delete(key);
      }
    }
    return;
  }
  if (state.autoCollapse) {
    state.expanded = new Set([taskIdx]);
    state.expandedSubtasks = new Set();
  } else {
    state.expanded.add(taskIdx);
  }
}

export function toggleSubtaskExpanded(taskIdx, subIdx) {
  const subKey = `${taskIdx}:${subIdx}`;
  if (state.expandedSubtasks.has(subKey)) {
    state.expandedSubtasks.delete(subKey);
    return;
  }
  if (state.autoCollapse) {
    state.expanded = new Set([taskIdx]);
    state.expandedSubtasks = new Set([subKey]);
  } else {
    state.expandedSubtasks.add(subKey);
  }
}

export function markNewKeys(currentKeys) {
  state.prevRenderedKeys = currentKeys;
}

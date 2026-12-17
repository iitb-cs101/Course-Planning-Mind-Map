import { ZOOM_STEP } from './constants.js';
import { state } from './state.js';
import { PlanStorage } from './storage.js';
import { showToast } from './utils.js';
import { renderRoles, renderTimings } from './filters.js';
import { isMobileSidebar, setSidebarOpen, toggleSidebar, setZoom, fitToView } from './viewport.js';
import { toggleWithAnchor } from './layouts/common.js';
import { layout, setLayoutMode } from './layouts/index.js';
import { exportPNG, exportSVG, exportCSV, copyChecklistToClipboard } from './export.js';
import { renderPrintHandout, printHandout } from './print.js';
import { undoEdit, redoEdit } from './history.js';
import { selectPlan, toggleDefaultPlan, toggleDefaultLayout, preloadTemplates } from './plans.js';
import {
  isModalOpen,
  closeModal,
  openSaveAsModal,
  saveCurrentSavedPlan,
  openRenameSavedPlanModal,
  triggerImportCSV,
  handleImportCSVFile,
  discardUnsavedEdits,
  openDeleteSavedPlanModal,
  closeContextMenu,
  openNodeContextMenu,
  initModalEvents
} from './editor.js';

initModalEvents();

const viewportEl = document.getElementById('viewport');
const contextMenuEl = document.getElementById('nodeContextMenu');
const mainLayoutEl = document.getElementById('mainLayout');
const exportMenu = document.getElementById('exportMenu');

viewportEl.addEventListener('contextmenu', e => {
  const target = e.target.closest('[data-node-type]');
  if (!target) return;
  e.preventDefault();
  openNodeContextMenu(target, e.clientX, e.clientY);
});

window.addEventListener('beforeunload', e => {
  if (state.isDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// --- Toolbar & Sidebar Event Wiring ---
document.getElementById('templateSelect').onchange = e => selectPlan(e.target.value);
document.getElementById('defaultPlanBtn').onclick = toggleDefaultPlan;
document.getElementById('undoBtn').onclick = undoEdit;
document.getElementById('redoBtn').onclick = redoEdit;
document.getElementById('saveBtn').onclick = saveCurrentSavedPlan;
document.getElementById('saveAsBtn').onclick = openSaveAsModal;
document.getElementById('importCsvInput').onchange = e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) handleImportCSVFile(file);
};
window.addEventListener('beforeprint', renderPrintHandout);
document.querySelector('.root').onclick = () => toggleWithAnchor('root', () => { state.rootExpanded = !state.rootExpanded; });
document.getElementById('search').oninput = e => {
  state.search = e.target.value.trim().toLowerCase();
  renderRoles();
  renderTimings();
  layout();
};
document.getElementById('expandAll').onclick = () => {
  state.rootExpanded = true;
  state.expanded = new Set(state.tasks.map((_, i) => i));
  state.expandedSubtasks = new Set(state.tasks.flatMap((t, taskIndex) => t.subtasks.map((_, subIndex) => `${taskIndex}:${subIndex}`)));
  layout();
  fitToView();
};
document.getElementById('collapseAll').onclick = () => {
  state.rootExpanded = false;
  state.expanded = new Set();
  state.expandedSubtasks = new Set();
  layout();
  fitToView();
};

const autoCollapseToggle = document.getElementById('autoCollapseToggle');
autoCollapseToggle.checked = state.autoCollapse;
autoCollapseToggle.onchange = e => {
  state.autoCollapse = Boolean(e.target.checked);
  PlanStorage.setAutoCollapse(state.autoCollapse);
  showToast(state.autoCollapse ? 'Auto-collapse enabled' : 'Auto-collapse disabled');
};

document.getElementById('clearRolesBtn').onclick = () => {
  state.activeRoles.clear();
  renderRoles();
  renderTimings();
  layout();
};

setSidebarOpen(!isMobileSidebar());
document.getElementById('toggleSidebar').onclick = toggleSidebar;
document.getElementById('sidebarBackdrop').onclick = () => setSidebarOpen(false);
document.getElementById('closeSidebarMobile').onclick = () => setSidebarOpen(false);

document.getElementById('exportBtn').onclick = e => {
  e.stopPropagation();
  closeContextMenu();
  const willOpen = !exportMenu.classList.contains('open');
  exportMenu.style.left = '';
  exportMenu.style.right = '';
  exportMenu.classList.toggle('open', willOpen);
  if (willOpen) {
    const rect = exportMenu.getBoundingClientRect();
    if (rect.left < 10) {
      exportMenu.style.right = 'auto';
      exportMenu.style.left = '0';
    }
  }
};
document.addEventListener('click', () => { exportMenu.classList.remove('open'); closeContextMenu(); });
document.getElementById('importCsv').onclick = () => { exportMenu.classList.remove('open'); triggerImportCSV(); };
document.getElementById('exportPng').onclick = () => { exportMenu.classList.remove('open'); exportPNG(); };
document.getElementById('exportSvg').onclick = () => { exportMenu.classList.remove('open'); exportSVG(); };
document.getElementById('exportCsv').onclick = () => { exportMenu.classList.remove('open'); exportCSV(); };
document.getElementById('printHandoutBtn').onclick = () => { exportMenu.classList.remove('open'); printHandout(); };
document.getElementById('copyChecklist').onclick = () => { exportMenu.classList.remove('open'); copyChecklistToClipboard(); };
document.getElementById('renameSavedPlan').onclick = () => { exportMenu.classList.remove('open'); openRenameSavedPlanModal(); };
document.getElementById('discardEdits').onclick = () => { exportMenu.classList.remove('open'); discardUnsavedEdits(); };
document.getElementById('deleteSavedPlan').onclick = () => { exportMenu.classList.remove('open'); openDeleteSavedPlanModal(); };

document.getElementById('modeRadial').onclick = () => setLayoutMode('radial');
document.getElementById('modeTree').onclick = () => setLayoutMode('tree');
document.getElementById('modeTimeline').onclick = () => setLayoutMode('timeline');
document.getElementById('defaultLayoutBtn').onclick = toggleDefaultLayout;
document.getElementById('zoomIn').onclick = () => setZoom(state.zoom + ZOOM_STEP);
document.getElementById('zoomOut').onclick = () => setZoom(state.zoom - ZOOM_STEP);
document.getElementById('zoomLabel').onclick = () => setZoom(1);
document.getElementById('zoomFit').onclick = () => fitToView();

// --- Pan, Zoom, Pinch & Long-Press ---
viewportEl.addEventListener('wheel', e => {
  if (state.layoutMode === 'timeline') return;
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    setZoom(state.zoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
  }
}, { passive: false });

let panState = null;
viewportEl.addEventListener('mousedown', e => {
  if (state.layoutMode === 'timeline') return;
  if (e.button !== 0 || e.target.closest('.node')) return;
  panState = { x: e.clientX, y: e.clientY, left: viewportEl.scrollLeft, top: viewportEl.scrollTop };
  viewportEl.classList.add('panning');
});
window.addEventListener('mousemove', e => {
  if (!panState) return;
  viewportEl.scrollLeft = panState.left - (e.clientX - panState.x);
  viewportEl.scrollTop = panState.top - (e.clientY - panState.y);
});
window.addEventListener('mouseup', () => {
  if (!panState) return;
  panState = null;
  viewportEl.classList.remove('panning');
});

viewportEl.addEventListener('scroll', closeContextMenu);

let pinchState = null;
let longPressTimer = null;
let longPressStart = null;
let suppressNextClickUntil = 0;

function cancelLongPress() {
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  longPressStart = null;
}

viewportEl.addEventListener('touchstart', e => {
  if (e.touches.length === 2 && state.layoutMode !== 'timeline') {
    cancelLongPress();
    const [t1, t2] = e.touches;
    const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    const rect = viewportEl.getBoundingClientRect();
    const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
    const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
    pinchState = {
      dist,
      startZoom: state.zoom,
      canvasX: (viewportEl.scrollLeft + midX) / state.zoom,
      canvasY: (viewportEl.scrollTop + midY) / state.zoom
    };
    return;
  }
  if (e.touches.length === 1) {
    const touch = e.touches[0];
    const target = touch.target?.closest?.('[data-node-type]');
    if (target) {
      longPressStart = { x: touch.clientX, y: touch.clientY, target };
      longPressTimer = setTimeout(() => {
        if (!longPressStart) return;
        const opened = openNodeContextMenu(longPressStart.target, longPressStart.x, longPressStart.y);
        if (opened) suppressNextClickUntil = Date.now() + 450;
        cancelLongPress();
      }, 500);
    }
  }
}, { passive: true });

viewportEl.addEventListener('touchmove', e => {
  if (pinchState && e.touches.length === 2 && state.layoutMode !== 'timeline') {
    e.preventDefault();
    const [t1, t2] = e.touches;
    const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    if (pinchState.dist > 0) {
      const nextZoom = pinchState.startZoom * (dist / pinchState.dist);
      setZoom(nextZoom);
      const rect = viewportEl.getBoundingClientRect();
      const midX = (t1.clientX + t2.clientX) / 2 - rect.left;
      const midY = (t1.clientY + t2.clientY) / 2 - rect.top;
      viewportEl.scrollLeft = Math.max(0, Math.round(pinchState.canvasX * state.zoom - midX));
      viewportEl.scrollTop = Math.max(0, Math.round(pinchState.canvasY * state.zoom - midY));
    }
    return;
  }
  if (longPressStart && e.touches.length === 1) {
    const t = e.touches[0];
    if (Math.hypot(t.clientX - longPressStart.x, t.clientY - longPressStart.y) > 10) {
      cancelLongPress();
    }
  }
}, { passive: false });

viewportEl.addEventListener('touchend', e => {
  if (e.touches.length < 2) pinchState = null;
  cancelLongPress();
});
viewportEl.addEventListener('touchcancel', () => {
  pinchState = null;
  cancelLongPress();
});
viewportEl.addEventListener('click', e => {
  if (Date.now() < suppressNextClickUntil) {
    e.preventDefault();
    e.stopPropagation();
  }
}, true);

let lastIsMobile = isMobileSidebar();
let resizeFitTimer = null;
window.addEventListener('resize', () => {
  const nowMobile = isMobileSidebar();
  if (nowMobile !== lastIsMobile) {
    lastIsMobile = nowMobile;
    setSidebarOpen(!nowMobile);
  }
  clearTimeout(resizeFitTimer);
  resizeFitTimer = setTimeout(() => {
    if (state.layoutMode !== 'timeline') fitToView();
  }, 180);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (isModalOpen()) { closeModal(); return; }
    if (contextMenuEl.classList.contains('open')) { closeContextMenu(); return; }
    if (isMobileSidebar() && !mainLayoutEl.classList.contains('sidebar-collapsed')) { setSidebarOpen(false); return; }
  }
  if (isModalOpen()) return;
  if (document.activeElement === document.getElementById('search')) {
    if (e.key === 'Escape') { e.target.value = ''; state.search = ''; renderRoles(); renderTimings(); layout(); e.target.blur(); }
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoEdit(); return; }
    if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoEdit(); return; }
  }
  if (e.key === 's' || e.key === 'S') { e.preventDefault(); toggleSidebar(); }
  if (state.layoutMode === 'timeline') return;
  if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(state.zoom + ZOOM_STEP); }
  else if (e.key === '-') { e.preventDefault(); setZoom(state.zoom - ZOOM_STEP); }
  else if (e.key === '0') { e.preventDefault(); setZoom(1); }
  else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fitToView(); }
});

preloadTemplates();

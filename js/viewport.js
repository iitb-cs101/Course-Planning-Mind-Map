import { MIN_ZOOM, MAX_ZOOM } from './constants.js';
import { state } from './state.js';

export const isMobileSidebar = () => window.matchMedia('(max-width: 900px)').matches;

export function setSidebarOpen(open) {
  const mainLayoutEl = document.getElementById('mainLayout');
  const toggleSidebarBtn = document.getElementById('toggleSidebar');
  mainLayoutEl.classList.toggle('sidebar-collapsed', !open);
  toggleSidebarBtn.classList.toggle('active', open);
  toggleSidebarBtn.setAttribute('aria-expanded', String(open));
}

export function toggleSidebar() {
  const mainLayoutEl = document.getElementById('mainLayout');
  const isOpen = !mainLayoutEl.classList.contains('sidebar-collapsed');
  setSidebarOpen(!isOpen);
}

export function setZoom(v) {
  state.zoom = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v)) * 100) / 100;
  document.getElementById('canvas').style.transform = `scale(${state.zoom})`;
  const sizer = document.getElementById('canvasSizer');
  sizer.style.width = Math.round(state.canvasWidth * state.zoom) + 'px';
  sizer.style.height = Math.round(state.canvasHeight * state.zoom) + 'px';
  document.getElementById('zoomLabel').textContent = Math.round(state.zoom * 100) + '%';
  document.getElementById('zoomOut').disabled = state.zoom <= MIN_ZOOM;
  document.getElementById('zoomIn').disabled = state.zoom >= MAX_ZOOM;
}

export function fitToView() {
  if (state.layoutMode === 'timeline') return;
  const vp = document.getElementById('viewport');
  const pad = vp.clientWidth < 500 ? 16 : 36;
  const scale = Math.min(1, (vp.clientWidth - pad) / state.canvasWidth, (vp.clientHeight - pad) / state.canvasHeight);
  setZoom(scale);
  vp.scrollLeft = Math.max(0, Math.round((state.canvasWidth * state.zoom - vp.clientWidth) / 2));
  vp.scrollTop = Math.max(0, Math.round((state.canvasHeight * state.zoom - vp.clientHeight) / 2));
}

import { state } from '../state.js';
import { fitToView } from '../viewport.js';
import { updateDefaultLayoutUI } from '../plans.js';
import { syncModeUI, attachHoverHighlighting } from './common.js';
import { layoutTree } from './tree.js';
import { layoutRadial } from './radial.js';
import { layoutTimeline } from './timeline.js';

export function layout() {
  syncModeUI();
  const canvas = document.getElementById('canvas');
  canvas.classList.remove('has-hover');
  canvas.classList.toggle('radial-mode', state.layoutMode === 'radial');
  if (state.layoutMode === 'timeline') {
    layoutTimeline();
    return;
  }
  if (state.layoutMode === 'radial') layoutRadial();
  else layoutTree();
  attachHoverHighlighting();
}

export function setLayoutMode(mode) {
  state.layoutMode = mode;
  state.prevRenderedKeys = new Set();
  document.getElementById('modeRadial').classList.toggle('active', mode === 'radial');
  document.getElementById('modeTree').classList.toggle('active', mode === 'tree');
  document.getElementById('modeTimeline').classList.toggle('active', mode === 'timeline');
  updateDefaultLayoutUI();
  layout();
  if (mode !== 'timeline') fitToView();
  else document.getElementById('viewport').scrollTop = 0;
}

import { state } from './state.js';
import { serializeToCSV } from './csv.js';
import { PlanStorage } from './storage.js';
import { escapeXML, slugifyFilename, splitRoleItems, triggerDownload, showToast } from './utils.js';
import { getActiveRoleLabel } from './filters.js';
import { getTimelineGroups } from './layouts/timeline.js';

let measureCtx = null;
function getMeasureCtx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  return measureCtx;
}

export function wrapSVGText(text, maxWidth, font) {
  const ctx = getMeasureCtx();
  ctx.font = font;
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = line + ' ' + words[i];
    if (ctx.measureText(test).width <= maxWidth) line = test;
    else { lines.push(line); line = words[i]; }
  }
  lines.push(line);
  return lines;
}

export function buildGraphExportSVG() {
  const canvas = document.getElementById('canvas');
  const svgDom = document.getElementById('connectors');
  const isRadial = state.layoutMode === 'radial';
  const fontFamily = 'Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${state.canvasWidth}" height="${state.canvasHeight}" viewBox="0 0 ${state.canvasWidth} ${state.canvasHeight}">`,
    `<rect width="${state.canvasWidth}" height="${state.canvasHeight}" fill="#f7f8fc"/>`
  ];

  // Guide rings and connectors
  svgDom.querySelectorAll('circle').forEach(c => {
    parts.push(`<circle cx="${c.getAttribute('cx')}" cy="${c.getAttribute('cy')}" r="${c.getAttribute('r')}" fill="none" stroke="#e3e7f0" stroke-width="1" stroke-dasharray="4 6"/>`);
  });
  svgDom.querySelectorAll('path.connector').forEach(p => {
    parts.push(`<path d="${p.getAttribute('d')}" fill="none" stroke="${p.getAttribute('stroke') || '#ccd3e2'}" stroke-width="${p.getAttribute('stroke-width') || '1.8'}" stroke-opacity="${p.getAttribute('stroke-opacity') || '0.45'}"/>`);
  });

  // Root node
  const root = document.querySelector('.root');
  const rx = parseFloat(root.style.left) || 0, ry = parseFloat(root.style.top) || 0;
  const rw = root.offsetWidth || 158, rh = root.offsetHeight || 158;
  const rootMetaText = document.getElementById('rootMeta').textContent.replace('⌄', '').trim();
  const rootTitleText = document.getElementById('rootTitle').textContent.trim() || 'Course';
  if (isRadial) {
    const rcx = rx + rw / 2, rcy = ry + rh / 2;
    parts.push(`<circle cx="${rcx}" cy="${rcy}" r="${rw / 2}" fill="#182037"/>`);
    parts.push(`<text x="${rcx}" y="${rcy - 20}" text-anchor="middle" fill="#adb7d7" font-family="${fontFamily}" font-size="10" font-weight="800" letter-spacing="0.9">OVERVIEW</text>`);
    parts.push(`<text x="${rcx}" y="${rcy + 6}" text-anchor="middle" fill="#ffffff" font-family="${fontFamily}" font-size="20" font-weight="800">${escapeXML(rootTitleText)}</text>`);
    parts.push(`<text x="${rcx}" y="${rcy + 28}" text-anchor="middle" fill="#c7d2f0" font-family="${fontFamily}" font-size="11" font-weight="600">${escapeXML(rootMetaText)}</text>`);
  } else {
    parts.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="12" fill="#182037"/>`);
    parts.push(`<text x="${rx + 18}" y="${ry + 34}" fill="#adb7d7" font-family="${fontFamily}" font-size="10" font-weight="800" letter-spacing="0.9">OVERVIEW</text>`);
    parts.push(`<text x="${rx + 18}" y="${ry + 58}" fill="#ffffff" font-family="${fontFamily}" font-size="17" font-weight="800">${escapeXML(rootTitleText)}</text>`);
    parts.push(`<text x="${rx + 18}" y="${ry + 82}" fill="#c7d2f0" font-family="${fontFamily}" font-size="11" font-weight="600">${escapeXML(rootMetaText)}</text>`);
  }

  // Task, Sub-task, and Role cards
  canvas.querySelectorAll('#nodes .node').forEach(node => {
    const x = parseFloat(node.style.left) || 0, y = parseFloat(node.style.top) || 0;
    const w = node.offsetWidth, h = node.offsetHeight;
    parts.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#ffffff" stroke="#e1e5ef" stroke-width="1"/>`);

    if (node.classList.contains('task-node')) {
      const color = node.querySelector('.task-number')?.style.background || '#4a78ff';
      const num = node.querySelector('.task-number')?.textContent || '';
      const title = node.querySelector('.task-title')?.textContent || '';
      const meta = node.querySelector('.task-meta')?.textContent || '';
      parts.push(`<rect x="${x}" y="${y}" width="5" height="${h}" rx="2.5" fill="${escapeXML(color)}"/>`);
      parts.push(`<rect x="${x + 15}" y="${y + 14}" width="32" height="32" rx="8" fill="${escapeXML(color)}"/>`);
      parts.push(`<text x="${x + 31}" y="${y + 35}" text-anchor="middle" fill="#ffffff" font-family="${fontFamily}" font-size="14" font-weight="800">${escapeXML(num)}</text>`);
      const titleLines = wrapSVGText(title, w - 76, `800 18px ${fontFamily}`);
      let ty = y + 31;
      titleLines.forEach(line => {
        parts.push(`<text x="${x + 57}" y="${ty}" fill="#172033" font-family="${fontFamily}" font-size="18" font-weight="800">${escapeXML(line)}</text>`);
        ty += 22;
      });
      parts.push(`<text x="${x + 57}" y="${ty + 2}" fill="#687087" font-family="${fontFamily}" font-size="13">${escapeXML(meta)}</text>`);
    } else if (node.classList.contains('subtask')) {
      const color = node.style.getPropertyValue('--task-color') || '#4a78ff';
      const title = node.querySelector('.subtask-title')?.textContent || '';
      const timing = node.querySelector('.timing')?.textContent || '';
      parts.push(`<rect x="${x}" y="${y}" width="4" height="${h}" rx="2" fill="${escapeXML(color)}"/>`);
      const titleLines = wrapSVGText(title, w - 38, `700 16px ${fontFamily}`);
      let ty = y + 29;
      titleLines.forEach(line => {
        parts.push(`<text x="${x + 15}" y="${ty}" fill="#172033" font-family="${fontFamily}" font-size="16" font-weight="700">${escapeXML(line)}</text>`);
        ty += 21;
      });
      if (timing) {
        parts.push(`<text x="${x + 15}" y="${ty + 4}" fill="#7a8296" font-family="${fontFamily}" font-size="12">${escapeXML(timing)}</text>`);
        ty += 20;
      }
      const dots = [...node.querySelectorAll('.subtask-role-dot')];
      dots.forEach((dot, idx) => {
        parts.push(`<circle cx="${x + 19 + idx * 13}" cy="${ty + 4}" r="4.5" fill="${escapeXML(dot.style.background)}"/>`);
      });
      const rCountText = node.querySelector('.subtask-role-count')?.textContent || '';
      if (rCountText) {
        parts.push(`<text x="${x + 22 + dots.length * 13}" y="${ty + 8}" fill="#8790a5" font-family="${fontFamily}" font-size="11" font-weight="600">${escapeXML(rCountText)}</text>`);
      }
    } else if (node.classList.contains('role-card')) {
      const color = node.style.getPropertyValue('--role-color') || '#687087';
      const name = node.querySelector('.role-card-name')?.textContent || '';
      const lis = [...node.querySelectorAll('.role-card-list li')];
      const items = lis.length ? lis.map(li => '• ' + li.textContent) : [node.querySelector('.role-card-content')?.textContent || ''];
      parts.push(`<rect x="${x}" y="${y}" width="${w}" height="4" rx="2" fill="${escapeXML(color)}"/>`);
      parts.push(`<text x="${x + 14}" y="${y + 26}" fill="${escapeXML(color)}" font-family="${fontFamily}" font-size="12" font-weight="800" letter-spacing="0.35">${escapeXML(name.toUpperCase())}</text>`);
      let ty = y + 46;
      items.forEach(item => {
        const lines = wrapSVGText(item, w - 28, `400 13.5px ${fontFamily}`);
        lines.forEach(line => {
          parts.push(`<text x="${x + 14}" y="${ty}" fill="#364058" font-family="${fontFamily}" font-size="13.5">${escapeXML(line)}</text>`);
          ty += 19;
        });
        ty += 2;
      });
    }
  });

  parts.push('</svg>');
  return { svg: parts.join('\n'), width: state.canvasWidth, height: state.canvasHeight };
}

export function buildTimelineExportSVG() {
  const groups = getTimelineGroups();
  const fontFamily = 'Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
  const width = 920, padX = 44, cardW = width - padX * 2 - 26, startX = padX + 26;
  const els = [];
  let y = 42;
  const roleLabel = getActiveRoleLabel();
  const timingLabel = state.activeTiming === 'All' ? 'All phases' : state.activeTiming;
  const tplTitle = state.activePlan?.rootTitle || state.activePlan?.label || 'Course';
  els.push(`<text x="${padX}" y="${y}" fill="#172033" font-family="${fontFamily}" font-size="22" font-weight="800">${escapeXML(tplTitle)} Planning Checklist</text>`);
  y += 22;
  els.push(`<text x="${padX}" y="${y}" fill="#687087" font-family="${fontFamily}" font-size="13">${escapeXML(roleLabel)} · ${escapeXML(timingLabel)}</text>`);
  y += 28;

  const railStart = y + 8;
  groups.forEach(([phase, items]) => {
    els.push(`<circle cx="${padX + 7}" cy="${y + 7}" r="6" fill="#4a78ff"/>`);
    els.push(`<text x="${startX}" y="${y + 12}" fill="#172033" font-family="${fontFamily}" font-size="15" font-weight="800">◷ ${escapeXML(phase)}</text>`);
    y += 28;
    items.forEach(({ task, sub, roles }) => {
      const cardY = y;
      const inner = [];
      let cy = cardY + 24;
      inner.push(`<text x="${startX + 18}" y="${cy}" fill="${escapeXML(task.color)}" font-family="${fontFamily}" font-size="12" font-weight="700">${escapeXML((task.no ? task.no + '. ' : '') + task.title)}</text>`);
      cy += 24;
      inner.push(`<text x="${startX + 18}" y="${cy}" fill="#172033" font-family="${fontFamily}" font-size="17" font-weight="800">${escapeXML(sub.title)}</text>`);
      cy += 16;
      roles.forEach(r => {
        const rColor = state.roleMeta[r.name]?.dot || '#687087';
        const bulletItems = splitRoleItems(r.text);
        const lines = bulletItems.flatMap(it => wrapSVGText((bulletItems.length >= 2 ? '• ' : '') + it, cardW - 190, `400 13px ${fontFamily}`));
        const rowH = Math.max(24, lines.length * 18 + 8);
        inner.push(`<circle cx="${startX + 24}" cy="${cy + 11}" r="4.5" fill="${escapeXML(rColor)}"/>`);
        inner.push(`<text x="${startX + 36}" y="${cy + 15}" fill="${escapeXML(rColor)}" font-family="${fontFamily}" font-size="12" font-weight="800">${escapeXML(r.name.toUpperCase())}</text>`);
        lines.forEach((line, li) => {
          inner.push(`<text x="${startX + 176}" y="${cy + 15 + li * 18}" fill="#364058" font-family="${fontFamily}" font-size="13">${escapeXML(line)}</text>`);
        });
        cy += rowH + 4;
      });
      const cardH = cy - cardY + 12;
      els.push(`<rect x="${startX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="12" fill="#ffffff" stroke="#e1e5ef" stroke-width="1"/>`);
      els.push(`<rect x="${startX}" y="${cardY}" width="5" height="${cardH}" rx="2.5" fill="${escapeXML(task.color)}"/>`);
      els.push(...inner);
      y += cardH + 14;
    });
    y += 12;
  });

  const height = Math.max(360, y + 24);
  const rail = `<line x1="${padX + 7}" y1="${railStart}" x2="${padX + 7}" y2="${Math.max(railStart, y - 28)}" stroke="#dde2ec" stroke-width="2"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n<rect width="${width}" height="${height}" fill="#f7f8fc"/>\n${rail}\n${els.join('\n')}\n</svg>`;
  return { svg, width, height };
}

export function getExportSVGData() {
  return state.layoutMode === 'timeline' ? buildTimelineExportSVG() : buildGraphExportSVG();
}

export function exportSVG() {
  const { svg } = getExportSVGData();
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${slugifyFilename(state.activePlan?.rootTitle || state.activePlan?.label || 'course')}-${state.layoutMode}.svg`);
  showToast('Exported SVG');
}

export function exportPNG() {
  const { svg, width, height } = getExportSVGData();
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const c = document.createElement('canvas');
    c.width = Math.round(width * scale);
    c.height = Math.round(height * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    c.toBlob(blob => {
      if (blob) {
        triggerDownload(blob, `${slugifyFilename(state.activePlan?.rootTitle || state.activePlan?.label || 'course')}-${state.layoutMode}.png`);
        showToast('Exported PNG');
      }
    }, 'image/png');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast('PNG export failed');
  };
  img.src = url;
}

export function exportCSV() {
  if (!state.tasks.length) {
    showToast('Nothing to export');
    return;
  }
  const csv = serializeToCSV(state.tasks, state.roleColumns);
  const filename = state.activePlan?.file || `${slugifyFilename(state.activePlan?.label || 'course')}.csv`;
  PlanStorage.downloadCSV(filename, csv);
  showToast(`Downloaded ${filename}`);
}

export function buildChecklistText() {
  const groups = getTimelineGroups();
  const roleLabel = getActiveRoleLabel();
  const timingLabel = state.activeTiming === 'All' ? 'All phases' : state.activeTiming;
  const tplTitle = state.activePlan?.rootTitle || state.activePlan?.label || 'Course';
  const lines = [`# ${tplTitle} Planning Checklist (${roleLabel} · ${timingLabel})`, ''];
  groups.forEach(([phase, items]) => {
    lines.push(`## ${phase}`);
    items.forEach(({ task, sub, roles }) => {
      lines.push(`- **${task.title} — ${sub.title}**`);
      roles.forEach(r => {
        const subItems = splitRoleItems(r.text);
        if (subItems.length >= 2) {
          lines.push(`  - **${r.name}**:`);
          subItems.forEach(it => lines.push(`    - ${it}`));
        } else {
          lines.push(`  - **${r.name}**: ${r.text}`);
        }
      });
    });
    lines.push('');
  });
  return lines.join('\n').trim();
}

export async function copyChecklistToClipboard() {
  const text = buildChecklistText();
  try {
    await navigator.clipboard.writeText(text);
    showToast('Checklist copied to clipboard');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast('Checklist copied to clipboard');
  }
}

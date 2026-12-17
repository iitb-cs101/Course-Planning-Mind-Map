import { TEMPLATES } from './constants.js';
import { slugifyFilename, triggerDownload } from './utils.js';

// Storage adapter (browser localStorage + CSV download).
// Isolated so shifting to File System Access API or a backend API only touches this object.
export const PlanStorage = {
  STORAGE_KEY: 'hod_mindmap_saved_plans_v1',
  DEFAULT_KEY: 'hod_mindmap_default_plan_v1',
  DEFAULT_LAYOUT_KEY: 'hod_mindmap_default_layout_v1',
  AUTO_COLLAPSE_KEY: 'hod_mindmap_auto_collapse_v1',
  getAutoCollapse() {
    try {
      const v = localStorage.getItem(this.AUTO_COLLAPSE_KEY);
      return v === null ? true : v === 'true';
    } catch { return true; }
  },
  setAutoCollapse(enabled) {
    try { localStorage.setItem(this.AUTO_COLLAPSE_KEY, enabled ? 'true' : 'false'); } catch {}
  },
  getDefaultPlanId() {
    try { return localStorage.getItem(this.DEFAULT_KEY) || null; } catch { return null; }
  },
  setDefaultPlanId(id) {
    try {
      if (id) localStorage.setItem(this.DEFAULT_KEY, id);
      else localStorage.removeItem(this.DEFAULT_KEY);
    } catch {}
  },
  getDefaultLayoutMode() {
    try {
      const m = localStorage.getItem(this.DEFAULT_LAYOUT_KEY);
      return ['radial', 'tree', 'timeline'].includes(m) ? m : null;
    } catch { return null; }
  },
  setDefaultLayoutMode(mode) {
    try {
      if (['radial', 'tree', 'timeline'].includes(mode)) localStorage.setItem(this.DEFAULT_LAYOUT_KEY, mode);
      else localStorage.removeItem(this.DEFAULT_LAYOUT_KEY);
    } catch {}
  },
  listSaved() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  },
  getById(id) {
    return this.listSaved().find(p => p.id === id) || null;
  },
  _writeAll(plans) {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(plans));
  },
  saveAs({ name, csvText, baseTemplateId }) {
    const cleanName = name.trim();
    const plans = this.listSaved();
    const existingIdx = plans.findIndex(p => p.name.toLowerCase() === cleanName.toLowerCase());
    const file = `${slugifyFilename(cleanName)}.csv`;
    const now = new Date().toISOString();
    if (existingIdx !== -1) {
      plans[existingIdx] = { ...plans[existingIdx], name: cleanName, file, csvText, updatedAt: now };
      this._writeAll(plans);
      return plans[existingIdx];
    }
    const plan = {
      id: 'saved:' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      name: cleanName,
      file,
      baseTemplateId: baseTemplateId || null,
      updatedAt: now,
      csvText
    };
    plans.push(plan);
    this._writeAll(plans);
    return plan;
  },
  update(id, { csvText }) {
    const plans = this.listSaved();
    const idx = plans.findIndex(p => p.id === id);
    if (idx === -1) return null;
    plans[idx] = { ...plans[idx], csvText, updatedAt: new Date().toISOString() };
    this._writeAll(plans);
    return plans[idx];
  },
  rename(id, newName) {
    const cleanName = String(newName || '').trim();
    if (!cleanName) return { plan: null, error: 'Plan name is required.' };
    const plans = this.listSaved();
    const idx = plans.findIndex(p => p.id === id);
    if (idx === -1) return { plan: null, error: 'Saved plan not found.' };
    const collision = plans.find((p, i) => i !== idx && p.name.toLowerCase() === cleanName.toLowerCase());
    if (collision) return { plan: null, error: `Another saved plan named "${collision.name}" already exists.` };
    plans[idx] = {
      ...plans[idx],
      name: cleanName,
      file: `${slugifyFilename(cleanName)}.csv`,
      updatedAt: new Date().toISOString()
    };
    this._writeAll(plans);
    return { plan: plans[idx], error: null };
  },
  importCSV({ rawFilename, csvText }) {
    const plans = this.listSaved();
    const stripped = String(rawFilename || 'imported-plan').replace(/\.csv$/i, '').trim() || 'Imported Plan';
    const baseFile = `${slugifyFilename(stripped)}.csv`;
    const matchesExisting = (nameCandidate, fileCandidate) => {
      const nl = nameCandidate.toLowerCase(), fl = fileCandidate.toLowerCase();
      const inSaved = plans.some(p => p.name.toLowerCase() === nl || (p.file || '').toLowerCase() === fl);
      const inTemplates = TEMPLATES.some(t => t.label.toLowerCase() === nl || t.id.toLowerCase() === nl || t.file.toLowerCase() === fl);
      return inSaved || inTemplates;
    };
    let finalName = stripped;
    let finalFile = baseFile;
    let renamedWithTimestamp = false;
    if (matchesExisting(finalName, finalFile)) {
      renamedWithTimestamp = true;
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const timePart = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
      const timeSec = `${timePart}:${pad(d.getSeconds())}`;
      const fileDate = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
      const fileTime = `${pad(d.getHours())}${pad(d.getMinutes())}`;
      const fileTimeSec = `${fileTime}${pad(d.getSeconds())}`;
      finalName = `${stripped} (${datePart} ${timePart})`;
      finalFile = `${slugifyFilename(stripped)}-${fileDate}-${fileTime}.csv`;
      if (matchesExisting(finalName, finalFile)) {
        finalName = `${stripped} (${datePart} ${timeSec})`;
        finalFile = `${slugifyFilename(stripped)}-${fileDate}-${fileTimeSec}.csv`;
      }
      let suffix = 2;
      while (matchesExisting(finalName, finalFile)) {
        finalName = `${stripped} (${datePart} ${timeSec} #${suffix})`;
        finalFile = `${slugifyFilename(stripped)}-${fileDate}-${fileTimeSec}-${suffix}.csv`;
        suffix++;
      }
    }
    const plan = {
      id: 'saved:' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      name: finalName,
      file: finalFile,
      baseTemplateId: null,
      updatedAt: new Date().toISOString(),
      csvText
    };
    plans.push(plan);
    this._writeAll(plans);
    return { plan, renamedWithTimestamp };
  },
  remove(id) {
    this._writeAll(this.listSaved().filter(p => p.id !== id));
    if (this.getDefaultPlanId() === id) this.setDefaultPlanId(null);
  },
  downloadCSV(filename, csvText) {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
  }
};

export function parseCSV(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i], n = text[i + 1];
    if (c === '"' && inQuotes && n === '"') { field += '"'; i++; }
    else if (c === '"') inQuotes = !inQuotes;
    else if (c === ',' && !inQuotes) { row.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !inQuotes) {
      if (c === '\r' && n === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map(h => h.trim());
  return rows
    .filter(r => r.length && r.some(v => v && v.trim()))
    .map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim().replace(/\r\n/g, '\n')])));
}

export function csvEscape(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function serializeToCSV(tasks, roleColumns) {
  const headers = ['No.', 'Task', 'Sub-Task', 'When to do', ...roleColumns];
  const lines = [headers.map(csvEscape).join(',')];
  let rowNo = 1;
  tasks.forEach(t => {
    t.subtasks.forEach((s, si) => {
      const roleMap = new Map(s.roles.map(r => [r.name, r.text]));
      const row = [
        String(rowNo++),
        si === 0 ? t.title : '',
        s.title,
        s.timing || '',
        ...roleColumns.map(role => roleMap.get(role) || '')
      ];
      lines.push(row.map(csvEscape).join(','));
    });
  });
  return lines.join('\n') + '\n';
}

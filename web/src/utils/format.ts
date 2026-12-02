export function formatDuration(seconds: number): string {
  if (seconds <= 0) return 'Ready now';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatLocalDateTime(offsetSec: number, baseMs: number = Date.now()): string {
  const target = new Date(baseMs + offsetSec * 1000);
  const now = new Date(baseMs);
  const sameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();

  const timeStr = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today, ${timeStr}`;

  const dateStr = target.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  return `${dateStr}, ${timeStr}`;
}

export function minutesToTimeInput(min: number): string {
  const m = ((min % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function timeInputToMinutes(val: string): number {
  const [hh, mm] = val.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return 0;
  return hh * 60 + mm;
}

export function formatCost(cost: number, resource: string): string {
  if (cost <= 0) return 'Active';
  const suffix = resource === 'dark_elixir' ? 'DE' : resource === 'elixir' ? 'Elixir' : 'Gold';
  if (cost >= 1_000_000) return `${(cost / 1_000_000).toFixed(1)}M ${suffix}`;
  if (cost >= 1_000) return `${Math.round(cost / 1_000)}K ${suffix}`;
  return `${cost} ${suffix}`;
}

export function resourceAccent(resource: string): string {
  switch (resource) {
    case 'elixir':
      return 'text-fuchsia-700 bg-fuchsia-100 border-fuchsia-300 dark:text-fuchsia-300 dark:bg-fuchsia-500/15 dark:border-fuchsia-500/30';
    case 'dark_elixir':
      return 'text-violet-700 bg-violet-100 border-violet-300 dark:text-violet-300 dark:bg-violet-500/15 dark:border-violet-500/30';
    default:
      return 'text-amber-800 bg-amber-100 border-amber-300 dark:text-amber-300 dark:bg-amber-500/15 dark:border-amber-500/30';
  }
}

export function reasonBadge(reason: string, isMerge: boolean): string {
  if (isMerge || reason.includes('Town Hall')) {
    return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-400/40';
  }
  if (reason.includes('Prerequisite')) {
    return 'bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-400/40';
  }
  if (reason.includes('Must Max')) {
    return 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300 dark:bg-fuchsia-500/20 dark:text-fuchsia-200 dark:border-fuchsia-400/40';
  }
  if (reason.includes('Core Offense')) {
    return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-400/40';
  }
  if (reason === 'Active') {
    return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-400/40';
  }
  return 'bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
}

export function buildExportFilename(prefix: string, tag: string, ext: string): string {
  const cleanTag = tag.trim().replace(/[\\/:*?"<>|]/g, '');
  const formattedTag = cleanTag.startsWith('#') ? cleanTag : `#${cleanTag}`;
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const ts = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${prefix}-${formattedTag}-${ts}.${ext}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

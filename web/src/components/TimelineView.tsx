import { createMemo, createSignal, For, Show } from 'solid-js';
import {
  CalendarRange,
  ListOrdered,
  CheckSquare,
  Square,
  Sparkles,
  Hammer,
  FlaskConical,
  PawPrint,
  ZoomIn,
  ZoomOut,
  Clock,
  Moon,
  FileText,
  Table,
} from 'lucide-solid';
import type { ScheduledTask, UserPreferences, VillageSummary } from '../types';
import {
  buildExportFilename,
  downloadTextFile,
  formatCost,
  formatDuration,
  formatLocalDateTime,
  minutesToTimeInput,
  reasonBadge,
  resourceAccent,
} from '../utils/format';

interface Props {
  tasks: ScheduledTask[];
  summary: VillageSummary;
  prefs: UserPreferences;
}

const ARMY_NAMES = new Set([
  'Army Camp',
  'Barracks',
  'Dark Barracks',
  'Spell Factory',
  'Dark Spell Factory',
  'Workshop',
  'Clan Castle',
  'Hero Hall',
  'Pet House',
  'Blacksmith',
  'Squad Barracks',
]);

const ZOOM_PRESETS = [
  { label: '1d', pxPerDay: 680 },
  { label: '3d', pxPerDay: 340 },
  { label: '1w', pxPerDay: 190 },
  { label: '2w', pxPerDay: 115 },
  { label: '1m', pxPerDay: 36 },
];

export function TimelineView(props: Props) {
  const [view, setView] = createSignal<'gantt' | 'list' | 'todo'>('gantt');
  const [laneFilter, setLaneFilter] = createSignal<string>('all');
  const [pxPerDay, setPxPerDay] = createSignal<number>(190);
  const [hideChecked, setHideChecked] = createSignal<boolean>(false);

  const isCompactZoom = () => pxPerDay() < 100;

  // Dynamic hour tick step based on current zoom (pxPerDay)
  const hourTicks = createMemo(() => {
    const px = pxPerDay();
    if (px >= 550) {
      return [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
    }
    if (px >= 260) {
      return [0, 4, 8, 12, 16, 20];
    }
    if (px >= 150) {
      return [0, 6, 12, 18];
    }
    return [0, 12];
  });

  const formatHourTick = (h: number, compactLabels: boolean) => {
    if (h === 0) return compactLabels ? '12a' : '12 AM';
    if (h === 12) return compactLabels ? '12p' : '12 PM';
    if (h < 12) return compactLabels ? `${h}a` : `${h} AM`;
    return compactLabels ? `${h - 12}p` : `${h - 12} PM`;
  };

  const loadChecked = (): Record<string, boolean> => {
    try {
      const raw = localStorage.getItem('clashforge_todo_checked_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };
  const [checkedMap, setCheckedMap] = createSignal<Record<string, boolean>>(loadChecked());

  const taskKey = (t: ScheduledTask) => `${t.entity_id}:${t.from_lvl}->${t.to_lvl}:${t.lane}`;
  const toggleCheck = (t: ScheduledTask) => {
    const key = taskKey(t);
    setCheckedMap((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('clashforge_todo_checked_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Ordered strictly by when to build (start_sec, then end_sec, then lane)
  const orderedTodoAll = createMemo(() => {
    return props.tasks
      .filter((t) => t.reason !== 'Active')
      .slice()
      .sort((a, b) => a.start_sec - b.start_sec || a.end_sec - b.end_sec || a.lane.localeCompare(b.lane));
  });

  const todoTasks = createMemo(() => {
    const ordered = orderedTodoAll();
    if (!hideChecked()) return ordered;
    const map = checkedMap();
    return ordered.filter((t) => !map[taskKey(t)]);
  });

  const resourceTotals = createMemo(() => {
    let gold = 0;
    let elixir = 0;
    let de = 0;
    const map = checkedMap();
    for (const t of orderedTodoAll()) {
      if (map[taskKey(t)]) continue;
      if (t.resource === 'elixir') elixir += t.cost;
      else if (t.resource === 'dark_elixir') de += t.cost;
      else gold += t.cost;
    }
    return { gold, elixir, de };
  });

  const lanes = createMemo(() => {
    const out: string[] = [];
    if (props.prefs.village_scope !== 'builder') {
      for (let i = 1; i <= props.summary.total_builders; i++) {
        out.push(`Builder ${i}`);
      }
      out.push('Laboratory', 'Pet House');
    }
    if (props.prefs.village_scope !== 'home' && props.summary.bb_total_builders > 0) {
      for (let i = 1; i <= props.summary.bb_total_builders; i++) {
        out.push(`BB Builder ${i}`);
      }
      out.push('Star Lab');
      if (props.summary.clock_tower_lvl > 0) {
        out.push('Clock Tower');
      }
    }
    return out;
  });

  const maxEndSec = createMemo(() => {
    let m = 30 * 86400;
    for (const t of props.tasks) {
      if (t.end_sec > m) m = t.end_sec;
    }
    return m;
  });

  const totalDays = createMemo(() => Math.max(30, Math.ceil(maxEndSec() / 86400)));
  const canvasWidthPx = createMemo(() => Math.round(totalDays() * pxPerDay()));

  const dayHeaders = createMemo(() => {
    const now = new Date();
    const startMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const days: {
      dayIndex: number;
      label: string;
      shortLabel: string;
      leftPx: number;
      widthPx: number;
      sleepLeftPx: number;
      sleepWidthPx: number;
    }[] = [];
    const offsetSec = (now.getTime() - startMidnight) / 1000;

    for (let d = 0; d <= totalDays(); d++) {
      const date = new Date(startMidnight + d * 86400 * 1000);
      const label = date.toLocaleDateString('en-US', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
      const shortLabel = date.toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
      });
      const dayStartSec = d * 86400 - offsetSec;
      const leftPx = (dayStartSec / 86400) * pxPerDay();
      const sStart = props.prefs.sleep_start_min;
      const sEnd = props.prefs.sleep_end_min;
      const sleepDurMin = sStart < sEnd ? sEnd - sStart : 1440 - sStart + sEnd;
      const sleepStartSec = dayStartSec + sStart * 60;
      const sleepLeftPx = (sleepStartSec / 86400) * pxPerDay();
      const sleepWidthPx = (sleepDurMin / 1440) * pxPerDay();

      days.push({
        dayIndex: d,
        label,
        shortLabel,
        leftPx,
        widthPx: pxPerDay(),
        sleepLeftPx,
        sleepWidthPx,
      });
    }
    return days;
  });

  const filteredTasks = createMemo(() => {
    if (laneFilter() === 'all') return props.tasks;
    return props.tasks.filter((t) => t.lane === laneFilter());
  });

  const getBarStyle = (t: ScheduledTask) => {
    if (t.category === 'clock_tower') {
      return 'bg-teal-400 text-slate-950 border-teal-200';
    }
    if (t.entity_id === 1000001 || t.is_merge) {
      return 'bg-amber-500 text-slate-950 border-amber-300';
    }
    if (t.category === 'hero') {
      return 'bg-blue-600 text-white border-blue-400/60';
    }
    if (t.category === 'defense') {
      return 'bg-red-600 text-white border-red-400/60';
    }
    if (t.category === 'troop' || t.category === 'pet' || ARMY_NAMES.has(t.name)) {
      return 'bg-violet-600 text-white border-violet-400/60';
    }
    return 'bg-emerald-600 text-white border-emerald-400/60';
  };

  const laneMeta = (lane: string) => {
    if (lane === 'Laboratory') {
      return { sub: `Lv ${props.summary.lab_lvl}`, working: true, icon: 'lab' as const };
    }
    if (lane === 'Star Lab') {
      return { sub: `Lv ${props.summary.star_lab_lvl}`, working: true, icon: 'lab' as const };
    }
    if (lane === 'Clock Tower') {
      return { sub: `Lv ${props.summary.clock_tower_lvl}`, working: true, icon: 'clock' as const };
    }
    if (lane === 'Pet House') {
      return { sub: `Lv ${props.summary.pet_house_lvl}`, working: true, icon: 'pet' as const };
    }
    const isWorking = props.tasks.some((t) => t.lane === lane && t.reason === 'Active');
    return {
      sub: isWorking ? 'WORKING' : 'IDLE',
      working: isWorking,
      icon: 'builder' as const,
    };
  };

  const scopeLabel = () =>
    props.prefs.village_scope === 'both'
      ? 'Home + Builder Base'
      : props.prefs.village_scope === 'builder'
        ? 'Builder Base'
        : 'Home Village';

  const exportTodoMarkdown = () => {
    const baseMs = Date.now();
    const map = checkedMap();
    const lines = [
      `# ClashOptimizer Upgrade To-Do List (${props.summary.tag} · TH ${props.summary.town_hall})`,
      '',
      `- **Gold Needed:** ${formatCost(resourceTotals().gold, 'gold')}`,
      `- **Elixir Needed:** ${formatCost(resourceTotals().elixir, 'elixir')}`,
      `- **Dark Elixir Needed:** ${formatCost(resourceTotals().de, 'dark_elixir')}`,
      '',
      '| # | Done | Upgrade | Lane | Start (Local) | End (Local) | Duration | Cost | Priority |',
      '|---:|:---:|---|---|---|---|---|---|---|',
    ];
    orderedTodoAll().forEach((t, idx) => {
      const done = map[taskKey(t)] ? 'x' : ' ';
      const upg = `${t.name} ${t.is_merge ? '★ Merge Lv 1' : `${t.from_lvl} → ${t.to_lvl}`}`;
      const start = t.start_sec === 0 ? 'NOW' : formatLocalDateTime(t.start_sec, baseMs);
      const end = formatLocalDateTime(t.end_sec, baseMs);
      const dur = formatDuration(t.end_sec - t.start_sec);
      const cost = formatCost(t.cost, t.resource);
      lines.push(`| ${idx + 1} | [${done}] | ${upg} | ${t.lane} | ${start} | ${end} | ${dur} | ${cost} | ${t.reason} |`);
    });
    downloadTextFile(
      buildExportFilename('clashoptimizer-todo', props.summary.tag, 'md'),
      lines.join('\n'),
      'text/markdown'
    );
  };

  const exportTodoCsv = () => {
    const baseMs = Date.now();
    const map = checkedMap();
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ['Step', 'Done', 'Item', 'From', 'To', 'Lane', 'Start Local', 'End Local', 'Duration', 'Cost', 'Resource', 'Priority'].join(','),
    ];
    orderedTodoAll().forEach((t, idx) => {
      const done = map[taskKey(t)] ? 'Yes' : 'No';
      const start = t.start_sec === 0 ? 'NOW' : formatLocalDateTime(t.start_sec, baseMs);
      const end = formatLocalDateTime(t.end_sec, baseMs);
      rows.push(
        [
          idx + 1,
          done,
          esc(t.name),
          t.is_merge ? 'Merge' : t.from_lvl,
          t.to_lvl,
          esc(t.lane),
          esc(start),
          esc(end),
          esc(formatDuration(t.end_sec - t.start_sec)),
          t.cost,
          esc(t.resource),
          esc(t.reason),
        ].join(',')
      );
    });
    downloadTextFile(
      buildExportFilename('clashoptimizer-todo', props.summary.tag, 'csv'),
      rows.join('\n'),
      'text/csv'
    );
  };

  return (
    <div class="rounded-2xl bg-white dark:bg-[#111622] border border-slate-200 dark:border-slate-800/90 shadow-sm dark:shadow-2xl overflow-hidden">
      {/* Header Toolbar */}
      <div class="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-[#141a29]">
        <div class="flex items-center gap-3">
          <h2 class="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">Timeline</h2>
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            {scopeLabel()}
          </span>
          <span class="text-sm text-slate-500 dark:text-slate-400 hidden sm:inline">
            {props.tasks.length} upgrades · {totalDays()}d horizon
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          {/* Zoom Controls (only in Gantt view) */}
          <Show when={view() === 'gantt'}>
            <div class="flex items-center rounded-xl bg-white dark:bg-slate-950/90 p-1 border border-slate-200 dark:border-slate-800 gap-0.5">
              <For each={ZOOM_PRESETS}>
                {(preset) => (
                  <button
                    onClick={() => setPxPerDay(preset.pxPerDay)}
                    class={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      Math.abs(pxPerDay() - preset.pxPerDay) < 12
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                )}
              </For>
              <div class="w-px h-4 bg-slate-200 dark:bg-slate-800 mx-1" />
              <button
                onClick={() => setPxPerDay((p) => Math.max(28, p - 30))}
                title="Zoom out"
                class="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ZoomOut class="w-4 h-4" />
              </button>
              <button
                onClick={() => setPxPerDay((p) => Math.min(900, p + 50))}
                title="Zoom in"
                class="p-1 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <ZoomIn class="w-4 h-4" />
              </button>
            </div>
          </Show>

          {/* View Switcher */}
          <div class="flex rounded-xl bg-white dark:bg-slate-950/90 p-1 border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => setView('gantt')}
              class={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                view() === 'gantt'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarRange class="w-4 h-4" /> Gantt
            </button>
            <button
              onClick={() => setView('list')}
              class={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                view() === 'list'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ListOrdered class="w-4 h-4" /> Step List
            </button>
            <button
              onClick={() => setView('todo')}
              class={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                view() === 'todo'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CheckSquare class="w-4 h-4" /> To-Do List
            </button>
          </div>
        </div>
      </div>

      {/* GANTT VIEW */}
      <Show when={view() === 'gantt'}>
        <div class="overflow-x-auto relative">
          <div class="flex min-w-full w-max">
            {/* Sticky Left Lane Column */}
            <div class="w-32 sm:w-44 shrink-0 sticky left-0 z-20 bg-slate-50 dark:bg-[#121723] border-r border-slate-200 dark:border-slate-800/90 shadow-md dark:shadow-lg dark:shadow-black/40">
              <div
                class={`${
                  isCompactZoom() ? 'h-9' : 'h-13'
                } border-b border-slate-200 dark:border-slate-800/90 px-2.5 sm:px-3 flex items-center text-xs font-semibold uppercase tracking-wider text-slate-500`}
              >
                Queue
              </div>

              <For each={lanes()}>
                {(lane) => {
                  const meta = () => laneMeta(lane);
                  return (
                    <div class="h-13 border-b border-slate-200/80 dark:border-slate-800/60 px-2.5 sm:px-3 flex items-center gap-2 sm:gap-2.5">
                      <div class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 flex items-center justify-center shrink-0">
                        <Show when={meta().icon === 'builder'}>
                          <Hammer class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 dark:text-amber-400" />
                        </Show>
                        <Show when={meta().icon === 'lab'}>
                          <FlaskConical class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-fuchsia-600 dark:text-fuchsia-400" />
                        </Show>
                        <Show when={meta().icon === 'pet'}>
                          <PawPrint class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-600 dark:text-cyan-400" />
                        </Show>
                        <Show when={meta().icon === 'clock'}>
                          <Clock class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-600 dark:text-teal-400" />
                        </Show>
                      </div>
                      <div class="min-w-0">
                        <div class="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {lane.replace('Builder ', 'Builder #')}
                        </div>
                        <span
                          class={`inline-block mt-0.5 px-1.5 py-0 rounded text-[10px] font-bold tracking-wider border ${
                            meta().icon !== 'builder'
                              ? 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                              : meta().working
                                ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                                : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                          }`}
                        >
                          {meta().sub}
                        </span>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>

            {/* Scrollable Timeline Canvas */}
            <div class="relative flex-none" style={{ width: `${canvasWidthPx()}px` }}>
              {/* Calendar Date Ruler (reduces details when zoomed out > 2 weeks) */}
              <div
                class={`${
                  isCompactZoom() ? 'h-9' : 'h-13'
                } border-b border-slate-200 dark:border-slate-800/90 relative bg-slate-100/80 dark:bg-[#0e131e] overflow-hidden`}
              >
                <For each={dayHeaders()}>
                  {(day) => (
                    <Show
                      when={!isCompactZoom()}
                      fallback={
                        <Show when={day.dayIndex % 3 === 0}>
                          <div
                            class="absolute top-0 bottom-0 border-l border-slate-300/80 dark:border-slate-700/70 px-2 flex items-center text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap overflow-hidden"
                            style={{ left: `${day.leftPx}px`, width: `${day.widthPx * 3}px` }}
                          >
                            {day.shortLabel}
                          </div>
                        </Show>
                      }
                    >
                      <div
                        class="absolute top-0 bottom-0 border-l border-slate-300/80 dark:border-slate-700/70"
                        style={{ left: `${day.leftPx}px`, width: `${day.widthPx}px` }}
                      >
                        <div class="h-6.5 px-2 flex items-center text-xs font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800/70 truncate">
                          {day.label}
                        </div>
                        <div class="h-6.5 flex text-[11px] font-mono text-slate-500">
                          <For each={hourTicks()}>
                            {(hr, idx) => (
                              <span
                                class={`flex-1 px-1 flex items-center truncate ${
                                  idx() > 0 ? 'border-l border-slate-200 dark:border-slate-800/60' : ''
                                }`}
                              >
                                {formatHourTick(hr, hourTicks().length > 6)}
                              </span>
                            )}
                          </For>
                        </div>
                      </div>
                    </Show>
                  )}
                </For>
              </div>

              {/* Background Sleep Shading & Vertical Day Grid */}
              <div class="relative">
                <div class="absolute inset-0 pointer-events-none z-0 overflow-hidden">
                  <For each={dayHeaders()}>
                    {(day) => (
                      <>
                        <div
                          class="absolute top-0 bottom-0 border-l border-slate-200 dark:border-slate-800/70"
                          style={{ left: `${day.leftPx}px` }}
                        />
                        <Show when={!isCompactZoom()}>
                          <For each={hourTicks().slice(1)}>
                            {(hr) => (
                              <div
                                class="absolute top-0 bottom-0 border-l border-slate-200/60 dark:border-slate-800/35"
                                style={{ left: `${day.leftPx + (hr / 24) * day.widthPx}px` }}
                              />
                            )}
                          </For>
                        </Show>
                        <Show when={props.prefs.sleep_enabled}>
                          <div
                            class="absolute top-0 bottom-0 bg-indigo-200/35 dark:bg-indigo-950/30"
                            style={{ left: `${day.sleepLeftPx}px`, width: `${day.sleepWidthPx}px` }}
                          />
                        </Show>
                      </>
                    )}
                  </For>
                  <div class="absolute top-0 bottom-0 left-0 w-0.5 bg-amber-500 z-10" />
                </div>

                {/* Lane Rows */}
                <For each={lanes()}>
                  {(lane) => {
                    const laneTasks = () => props.tasks.filter((t) => t.lane === lane);
                    return (
                      <div class="h-13 border-b border-slate-200/80 dark:border-slate-800/60 relative z-10">
                        <For each={laneTasks()}>
                          {(t) => {
                            const leftPx = () => (t.start_sec / 86400) * pxPerDay();
                            const rawWidthPx = () =>
                              ((t.end_sec - t.start_sec) / 86400) * pxPerDay();
                            const widthPx = () => Math.max(4, rawWidthPx() - 2);
                            const showLabel = () => t.category !== 'clock_tower' && widthPx() >= 56;
                            const showMeta = () => !isCompactZoom() && widthPx() >= 140;
                            const showBadges = () => !isCompactZoom() && widthPx() >= 96;
                            const isActive = () => t.reason === 'Active';
                            const durLabel = () => formatDuration(t.end_sec - t.start_sec);

                            return (
                              <div
                                title={`${t.name} ${
                                  t.category === 'clock_tower'
                                    ? `(10x BB Boost · saves ${formatDuration(t.helper_boost_sec)} per lane)`
                                    : t.is_merge
                                      ? '(Merge Lv 1)'
                                      : `${t.from_lvl} → ${t.to_lvl}`
                                } · ${durLabel()}${t.cost > 0 ? ` · ${formatCost(t.cost, t.resource)}` : ''} · ${t.reason}`}
                                class={`absolute top-1.5 bottom-1.5 rounded-lg ${
                                  showLabel() ? 'px-2 justify-between' : 'px-0 justify-center'
                                } flex items-center gap-2 overflow-hidden shadow-sm transition-transform hover:brightness-110 ${getBarStyle(
                                  t
                                )} ${isActive() ? 'border-2 border-dashed border-amber-400' : 'border'}`}
                                style={{ left: `${leftPx()}px`, width: `${widthPx()}px` }}
                              >
                                <Show when={showLabel()} fallback={null}>
                                  <div class="flex items-center gap-2 min-w-0">
                                    <span class="text-xs font-extrabold truncate">
                                      {t.name}{' '}
                                      <Show when={widthPx() >= 84}>
                                        <span class="font-mono font-semibold opacity-95">
                                          {t.is_merge ? '★ Merge' : `${t.from_lvl} → ${t.to_lvl}`}
                                        </span>
                                      </Show>
                                    </span>
                                    <Show when={showMeta()}>
                                      <span class="text-xs font-mono opacity-85 shrink-0 hidden sm:inline">
                                        {durLabel()}
                                        <Show when={t.cost > 0}> · {formatCost(t.cost, t.resource)}</Show>
                                      </span>
                                    </Show>
                                  </div>

                                  <Show when={showBadges()}>
                                    <div class="flex items-center gap-1 shrink-0">
                                      <Show when={t.helper_boost_sec > 0}>
                                        <span class="px-1 py-0.5 rounded bg-black/25 text-[10px] font-mono text-emerald-200">
                                          -{formatDuration(t.helper_boost_sec)}
                                        </span>
                                      </Show>
                                      <Show when={isActive()}>
                                        <span class="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black tracking-wider">
                                          NOW
                                        </span>
                                      </Show>
                                    </div>
                                  </Show>
                                </Show>
                              </div>
                            );
                          }}
                        </For>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Legend */}
        <div class="px-5 py-2.5 bg-slate-50 dark:bg-[#0e131e] border-t border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-violet-600"></span> Army / Lab / Pets
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-red-600"></span> Defense
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-emerald-600"></span> Resource / Storage
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-blue-600"></span> Hero
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Town Hall / Merge
          </span>
          <span class="flex items-center gap-1.5">
            <span class="w-4 h-2.5 rounded border-2 border-dashed border-amber-400"></span> Currently Upgrading
          </span>
          <Show when={props.prefs.sleep_enabled}>
            <span class="flex items-center gap-1.5">
              <span class="w-3.5 h-2.5 rounded bg-indigo-200/70 dark:bg-indigo-950/70 border border-indigo-400/50 dark:border-indigo-700/40"></span>{' '}
              Sleep ({minutesToTimeInput(props.prefs.sleep_start_min)}–{minutesToTimeInput(props.prefs.sleep_end_min)})
            </span>
          </Show>
        </div>
      </Show>

      {/* STEP LIST VIEW */}
      <Show when={view() === 'list'}>
        <div class="p-4 space-y-3">
          <div class="flex flex-wrap gap-1.5">
            <button
              onClick={() => setLaneFilter('all')}
              class={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                laneFilter() === 'all'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
              }`}
            >
              All Lanes
            </button>
            <For each={lanes()}>
              {(l) => (
                <button
                  onClick={() => setLaneFilter(l)}
                  class={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    laneFilter() === l
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {l}
                </button>
              )}
            </For>
          </div>

          <div class="overflow-x-auto max-h-[480px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table class="w-full text-left text-sm">
              <thead class="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 sticky top-0">
                <tr>
                  <th class="px-3 py-2.5 font-semibold">#</th>
                  <th class="px-3 py-2.5 font-semibold">Lane</th>
                  <th class="px-3 py-2.5 font-semibold">Upgrade</th>
                  <th class="px-3 py-2.5 font-semibold">Start → End</th>
                  <th class="px-3 py-2.5 font-semibold">Cost</th>
                  <th class="px-3 py-2.5 font-semibold">Priority</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200 dark:divide-slate-800/70 bg-white dark:bg-slate-900/40">
                <For each={filteredTasks()}>
                  {(t) => (
                    <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td class="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">{t.step_index}</td>
                      <td class="px-3 py-2 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">{t.lane}</td>
                      <td class="px-3 py-2 whitespace-nowrap">
                        <span class="font-semibold text-slate-900 dark:text-white">{t.name}</span>{' '}
                        <span class="font-mono text-amber-600 dark:text-amber-300">
                          {t.is_merge ? '(Merge Lv 1)' : `${t.from_lvl} → ${t.to_lvl}`}
                        </span>
                        <Show when={t.helper_boost_sec > 0}>
                          <span class="ml-2 inline-flex items-center gap-0.5 text-xs text-emerald-600 dark:text-emerald-300 font-mono">
                            <Sparkles class="w-3.5 h-3.5" /> -{formatDuration(t.helper_boost_sec)}
                          </span>
                        </Show>
                      </td>
                      <td class="px-3 py-2 font-mono text-slate-600 dark:text-slate-300">
                        {formatDuration(t.start_sec)} → {formatDuration(t.end_sec)}
                      </td>
                      <td class="px-3 py-2">
                        <span class={`px-2 py-0.5 rounded-md border text-xs font-mono ${resourceAccent(t.resource)}`}>
                          {t.category === 'clock_tower' ? 'Free (10x)' : formatCost(t.cost, t.resource)}
                        </span>
                      </td>
                      <td class="px-3 py-2">
                        <span class={`px-2 py-0.5 rounded-md border text-xs font-semibold ${reasonBadge(t.reason, t.is_merge)}`}>
                          {t.reason}
                        </span>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </div>
      </Show>

      {/* ORDERED TO-DO LIST VIEW */}
      <Show when={view() === 'todo'}>
        <div class="p-4 space-y-4">
          {/* Resource Summary & Controls */}
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-3.5">
            <div class="flex flex-wrap items-center gap-2 text-sm">
              <span class="text-slate-600 dark:text-slate-400 font-semibold mr-1">Remaining Resources:</span>
              <span class="px-2.5 py-1 rounded-lg border font-mono text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/10 border-amber-300 dark:border-amber-500/30">
                {formatCost(resourceTotals().gold, 'gold')}
              </span>
              <span class="px-2.5 py-1 rounded-lg border font-mono text-fuchsia-800 dark:text-fuchsia-300 bg-fuchsia-100 dark:bg-fuchsia-500/10 border-fuchsia-300 dark:border-fuchsia-500/30">
                {formatCost(resourceTotals().elixir, 'elixir')}
              </span>
              <span class="px-2.5 py-1 rounded-lg border font-mono text-violet-800 dark:text-violet-300 bg-violet-100 dark:bg-violet-500/10 border-violet-300 dark:border-violet-500/30">
                {formatCost(resourceTotals().de, 'dark_elixir')}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                onClick={exportTodoMarkdown}
                class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileText class="w-3.5 h-3.5" /> Export .md
              </button>
              <button
                onClick={exportTodoCsv}
                class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Table class="w-3.5 h-3.5" /> Export .csv
              </button>
              <button
                onClick={() => setHideChecked((v) => !v)}
                class={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  hideChecked()
                    ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {hideChecked() ? 'Showing Unchecked' : 'Hide Checked'}
              </button>
              <button
                onClick={() => {
                  setCheckedMap({});
                  try {
                    localStorage.removeItem('clashforge_todo_checked_v1');
                  } catch {}
                }}
                class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Clear Checks
              </button>
            </div>
          </div>

          {/* Ordered Checklist Items */}
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[500px] overflow-y-auto pr-1">
            <For each={todoTasks()}>
              {(t, idx) => {
                const isDone = () => !!checkedMap()[taskKey(t)];
                const duration = () => formatDuration(t.end_sec - t.start_sec);
                const startLocal = () =>
                  t.start_sec === 0 ? 'Start NOW' : formatLocalDateTime(t.start_sec);
                const endLocal = () => formatLocalDateTime(t.end_sec);

                return (
                  <div
                    onClick={() => toggleCheck(t)}
                    class={`flex items-start gap-3 rounded-xl border p-3.5 transition-all cursor-pointer ${
                      isDone()
                        ? 'bg-slate-100/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800/50 opacity-55'
                        : t.start_sec === 0
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/15'
                          : 'bg-slate-50 dark:bg-slate-950/75 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div class="mt-0.5 shrink-0 flex items-center gap-2">
                      <span class="text-xs font-mono font-bold text-slate-400 dark:text-slate-500 w-6">
                        #{idx() + 1}
                      </span>
                      <Show
                        when={isDone()}
                        fallback={<Square class="w-4 h-4 text-slate-400" />}
                      >
                        <CheckSquare class="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      </Show>
                    </div>

                    <div class="flex-1 min-w-0 space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <div
                          class={`text-sm font-bold truncate ${
                            isDone() ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {t.name}{' '}
                          <span class="font-mono text-amber-600 dark:text-amber-300">
                            {t.is_merge ? '★ Merge Lv 1' : `${t.from_lvl} → ${t.to_lvl}`}
                          </span>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <Show when={t.finishes_during_sleep}>
                            <span
                              title="Finishes during sleep window"
                              class="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-300 dark:border-indigo-400/40 text-indigo-800 dark:text-indigo-300 text-xs font-semibold flex items-center gap-1"
                            >
                              <Moon class="w-3 h-3" /> Sleep
                            </span>
                          </Show>
                          <span class={`px-2 py-0.5 rounded-md border text-xs font-semibold ${reasonBadge(t.reason, t.is_merge)}`}>
                            {t.reason}
                          </span>
                        </div>
                      </div>

                      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span class="font-semibold text-slate-700 dark:text-slate-300">
                          {t.lane.replace('Builder ', 'Builder #')}
                        </span>
                        <span class="flex items-center gap-1 font-mono text-sky-700 dark:text-sky-300">
                          <Clock class="w-3.5 h-3.5" /> {duration()}
                        </span>
                        <span class={`px-2 py-0 rounded border font-mono ${resourceAccent(t.resource)}`}>
                          {t.category === 'clock_tower' ? 'Free (10x)' : formatCost(t.cost, t.resource)}
                        </span>
                      </div>

                      <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
                        <span class={t.start_sec === 0 ? 'text-emerald-700 dark:text-emerald-300 font-bold' : 'text-slate-700 dark:text-slate-300'}>
                          {startLocal()}
                        </span>
                        <span class="text-slate-400 dark:text-slate-600"> → </span>
                        <span>Ends {endLocal()}</span>
                      </div>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}

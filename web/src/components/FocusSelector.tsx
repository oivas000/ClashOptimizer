import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import { Swords, Crown, PawPrint, Shield, Building2, Moon, Download, Upload } from 'lucide-solid';
import type { CatalogItemStatus, PriorityTier, UserPreferences, VillageScope } from '../types';
import { buildExportFilename, downloadTextFile, minutesToTimeInput, timeInputToMinutes } from '../utils/format';

interface Props {
  tag: string;
  villageScope: VillageScope;
  items: CatalogItemStatus[];
  prefs: UserPreferences;
  onSetTier: (id: number, tier: PriorityTier) => void;
  onBulkTier: (ids: number[], tier: PriorityTier) => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onImportRules: (newPrefs: UserPreferences) => void;
}

const TABS = [
  { key: 'troop', label: 'Troops & Spells', icon: Swords },
  { key: 'hero', label: 'Heroes', icon: Crown },
  { key: 'pet', label: 'Pets', icon: PawPrint },
  { key: 'defense', label: 'Defenses', icon: Shield },
  { key: 'other_building', label: 'Other Buildings', icon: Building2 },
] as const;

export function FocusSelector(props: Props) {
  const [focusVillage, setFocusVillage] = createSignal<'home' | 'builder'>('home');
  const [activeTab, setActiveTab] = createSignal<string>('troop');
  const [importError, setImportError] = createSignal<string | null>(null);
  let fileInputRef: HTMLInputElement | undefined;

  // Sync focusVillage automatically when user picks Home-only or Builder-only mode
  createEffect(() => {
    if (props.villageScope === 'home') {
      setFocusVillage('home');
    } else if (props.villageScope === 'builder') {
      setFocusVillage('builder');
      if (activeTab() === 'pet') setActiveTab('troop');
    }
  });

  const effectiveVillage = () =>
    props.villageScope === 'both' ? focusVillage() : props.villageScope;

  const visibleTabs = () =>
    effectiveVillage() === 'builder' ? TABS.filter((t) => t.key !== 'pet') : TABS;

  const itemMap = createMemo(() => {
    const map = new Map<number, CatalogItemStatus>();
    for (const i of props.items) map.set(i.id, i);
    return map;
  });

  // Key by primitive ID + equality check so clicking Focus/Norm/Skip never remounts cards or resets scroll
  const filteredItemIds = createMemo(
    () =>
      props.items
        .filter((i) => i.village === effectiveVillage() && i.category === activeTab())
        .map((i) => i.id),
    undefined,
    {
      equals: (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
    }
  );

  const getTier = (id: number): PriorityTier => props.prefs.focus[String(id)] ?? 'normal';

  const handleExportRules = () => {
    const clean = {
      focus: props.prefs.focus,
      gold_pass_discount: props.prefs.gold_pass_discount,
      rush_mode_enabled: props.prefs.rush_mode_enabled,
      cwl_hero_freeze: props.prefs.cwl_hero_freeze,
      horizon_days: props.prefs.horizon_days,
      sleep_enabled: props.prefs.sleep_enabled,
      sleep_start_min: props.prefs.sleep_start_min,
      sleep_end_min: props.prefs.sleep_end_min,
      village_scope: props.prefs.village_scope,
    };
    downloadTextFile(
      buildExportFilename('clashoptimizer-rules', props.tag, 'json'),
      JSON.stringify(clean, null, 2),
      'application/json'
    );
  };

  const handleImportFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<UserPreferences>;
      if (!parsed || typeof parsed !== 'object' || !parsed.focus) {
        throw new Error('Missing "focus" map in rules JSON.');
      }
      props.onImportRules({
        ...props.prefs,
        ...parsed,
        focus: { ...parsed.focus },
        village_scope: props.prefs.village_scope,
      });
      setImportError(null);
    } catch (err) {
      setImportError(`Invalid rules file: ${String(err)}`);
    } finally {
      input.value = '';
    }
  };

  return (
    <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-sm">
      <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <div>
            <h2 class="text-lg font-bold text-slate-900 dark:text-white">Focus & Priority Rules</h2>
            <p class="text-sm text-slate-600 dark:text-slate-400">
              Select Home Village and Builder Base priorities separately. Saved automatically.
            </p>
          </div>
          <Show when={props.villageScope === 'both'}>
            <div class="flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => setFocusVillage('home')}
                class={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  focusVillage() === 'home'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Home Village
              </button>
              <button
                onClick={() => {
                  setFocusVillage('builder');
                  if (activeTab() === 'pet') setActiveTab('troop');
                }}
                class={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  focusVillage() === 'builder'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Builder Base
              </button>
            </div>
          </Show>
        </div>

        {/* Global Modifiers + Export/Import Rules */}
        <div class="flex flex-wrap items-center gap-2.5">
          <label class="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5">
            <span>Gold Pass:</span>
            <select
              value={props.prefs.gold_pass_discount}
              onChange={(e) => props.onUpdatePrefs({ gold_pass_discount: Number(e.currentTarget.value) })}
              class="bg-transparent text-amber-600 dark:text-amber-300 font-semibold focus:outline-none cursor-pointer"
            >
              <option value={0} class="bg-white dark:bg-slate-900">0% (F2P)</option>
              <option value={10} class="bg-white dark:bg-slate-900">10%</option>
              <option value={15} class="bg-white dark:bg-slate-900">15%</option>
              <option value={20} class="bg-white dark:bg-slate-900">20%</option>
            </select>
          </label>

          <button
            onClick={() => props.onUpdatePrefs({ cwl_hero_freeze: !props.prefs.cwl_hero_freeze })}
            class={`px-3 py-1.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
              props.prefs.cwl_hero_freeze
                ? 'bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/40'
                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-950/80 dark:text-slate-400 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            CWL Hero Freeze: {props.prefs.cwl_hero_freeze ? 'ON' : 'OFF'}
          </button>

          {/* Sleep Time Range */}
          <div class="flex flex-wrap items-center gap-2 text-sm bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1">
            <button
              onClick={() => props.onUpdatePrefs({ sleep_enabled: !props.prefs.sleep_enabled })}
              class={`flex items-center gap-1.5 font-semibold cursor-pointer ${
                props.prefs.sleep_enabled ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-500'
              }`}
            >
              <Moon class="w-4 h-4" />
              Sleep {props.prefs.sleep_enabled ? 'ON' : 'OFF'}
            </button>
            <Show when={props.prefs.sleep_enabled}>
              <input
                type="time"
                value={minutesToTimeInput(props.prefs.sleep_start_min)}
                onChange={(e) =>
                  props.onUpdatePrefs({ sleep_start_min: timeInputToMinutes(e.currentTarget.value) })
                }
                class="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200 rounded px-1.5 py-0.5 text-xs font-mono border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-indigo-400"
              />
              <span class="text-slate-500">→</span>
              <input
                type="time"
                value={minutesToTimeInput(props.prefs.sleep_end_min)}
                onChange={(e) =>
                  props.onUpdatePrefs({ sleep_end_min: timeInputToMinutes(e.currentTarget.value) })
                }
                class="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-200 rounded px-1.5 py-0.5 text-xs font-mono border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-indigo-400"
              />
            </Show>
          </div>

          {/* Export / Import Rules */}
          <button
            onClick={handleExportRules}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Download class="w-4 h-4" /> Export Rules
          </button>
          <button
            onClick={() => fileInputRef?.click()}
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-950/80 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload class="w-4 h-4" /> Import Rules
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            class="hidden"
          />
        </div>
      </div>

      <Show when={importError()}>
        <div class="text-sm text-rose-600 dark:text-rose-400 font-medium">{importError()}</div>
      </Show>

      {/* Category Tabs */}
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div class="flex flex-wrap gap-1.5">
          <For each={visibleTabs()}>
            {(tab) => {
              const Icon = tab.icon;
              const isActive = () => activeTab() === tab.key;
              return (
                <button
                  onClick={() => setActiveTab(tab.key)}
                  class={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    isActive()
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                      : 'bg-slate-100 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <Icon class="w-4 h-4" />
                  {tab.label}
                </button>
              );
            }}
          </For>
        </div>

        <div class="flex items-center gap-1.5 text-sm">
          <span class="text-slate-500 mr-1">Tab bulk:</span>
          <button
            onClick={() => props.onBulkTier(filteredItemIds(), 'normal')}
            class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            All Normal
          </button>
          <button
            onClick={() => props.onBulkTier(filteredItemIds(), 'skip')}
            class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
          >
            Skip All
          </button>
        </div>
      </div>

      {/* Item Grid */}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
        <For each={filteredItemIds()}>
          {(id) => {
            const item = () => itemMap().get(id)!;
            const tier = () => getTier(id);
            const lvlSummary = () => {
              const lvls = item().levels;
              const unique = [...new Set(lvls)];
              return unique.length === 1 ? `Lv ${unique[0]}` : `Lv ${lvls.join(', ')}`;
            };
            return (
              <div class="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800/90 px-3 py-2.5">
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{item().name}</div>
                  <div class="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {lvlSummary()} <span class="text-slate-400 dark:text-slate-600">/ {item().max_lvl}</span>
                  </div>
                </div>
                <div class="flex rounded-lg bg-slate-200/80 dark:bg-slate-900 p-0.5 border border-slate-300 dark:border-slate-800 shrink-0">
                  {(['must_max', 'normal', 'skip'] as PriorityTier[]).map((t) => {
                    const label = t === 'must_max' ? 'Focus' : t === 'normal' ? 'Norm' : 'Skip';
                    const activeClass =
                      t === 'must_max'
                        ? 'bg-fuchsia-600 text-white'
                        : t === 'normal'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-700 text-white';
                    return (
                      <button
                        type="button"
                        onClick={() => props.onSetTier(id, t)}
                        class={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          tier() === t ? activeClass : 'text-slate-600 dark:text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }}
        </For>
      </div>
    </div>
  );
}

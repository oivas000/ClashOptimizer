import { createEffect, createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Flame, Upload, RotateCcw, AlertCircle, Sun, Moon, Monitor, Star } from 'lucide-solid';
import init, { analyze_village_json } from './wasm/coc_optimizer_wasm';
import type { OptimizationResult, PriorityTier, UserPreferences } from './types';
import { SAMPLE_VILLAGE_JSON } from './sampleVillage';
import { VillageOverview } from './components/VillageOverview';
import { FocusSelector } from './components/FocusSelector';
import { RushModePanel } from './components/RushModePanel';
import { TimelineView } from './components/TimelineView';

type ThemeMode = 'system' | 'light' | 'dark';

const DEFAULT_PREFS: UserPreferences = {
  focus: {
    '1000000': 'must_max', // Army Camp
    '1000014': 'must_max', // Clan Castle
    '28000001': 'must_max', // Archer Queen
    '28000002': 'must_max', // Grand Warden
    '28000004': 'must_max', // Royal Champion
    '28000006': 'must_max', // Minion Prince
    '4000059': 'must_max', // Electro Dragon
    '4000008': 'must_max', // Dragon
    '26000002': 'must_max', // Rage Spell
    '26000005': 'must_max', // Freeze Spell
    '73000010': 'must_max', // Spirit Fox
    '73000004': 'must_max', // Phoenix
    '73000008': 'must_max', // Diggy
  },
  gold_pass_discount: 0,
  rush_mode_enabled: false,
  cwl_hero_freeze: false,
  horizon_days: 90,
  sleep_enabled: true,
  sleep_start_min: 23 * 60,
  sleep_end_min: 7 * 60,
  village_scope: 'both',
};

const PREFS_STORAGE_KEY = 'clashforge_prefs_v1';
const VILLAGE_STORAGE_KEY = 'clashforge_village_v3';
const THEME_STORAGE_KEY = 'clashforge_theme_v1';

function loadCachedPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      focus: { ...DEFAULT_PREFS.focus, ...(parsed.focus ?? {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function loadCachedVillage(): string {
  try {
    return localStorage.getItem(VILLAGE_STORAGE_KEY) || SAMPLE_VILLAGE_JSON;
  } catch {
    return SAMPLE_VILLAGE_JSON;
  }
}

function loadCachedTheme(): ThemeMode {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    if (t === 'light' || t === 'dark' || t === 'system') return t;
  } catch {}
  return 'system';
}

export default function App() {
  const [wasmReady, setWasmReady] = createSignal(false);
  const [villageJson, setVillageJson] = createSignal(loadCachedVillage());
  const [draftJson, setDraftJson] = createSignal(loadCachedVillage());
  const [showImport, setShowImport] = createSignal(false);
  const [prefs, setPrefs] = createSignal<UserPreferences>(loadCachedPrefs());
  const [theme, setTheme] = createSignal<ThemeMode>(loadCachedTheme());
  const [result, setResult] = createSignal<OptimizationResult | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  onMount(async () => {
    await init();
    setWasmReady(true);
  });

  // Theme application (system default + user override)
  createEffect(() => {
    const mode = theme();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {}

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = mode === 'dark' || (mode === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', isDark);
    };
    apply();

    if (mode === 'system') {
      mq.addEventListener('change', apply);
      onCleanup(() => mq.removeEventListener('change', apply));
    }
  });

  createEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs()));
    } catch {}
  });

  createEffect(() => {
    try {
      localStorage.setItem(VILLAGE_STORAGE_KEY, villageJson());
    } catch {}
  });

  createEffect(() => {
    if (!wasmReady()) return;
    try {
      const payload: UserPreferences = {
        ...prefs(),
        now_unix_sec: Math.floor(Date.now() / 1000),
        local_offset_min: -new Date().getTimezoneOffset(),
      };
      const res = analyze_village_json(villageJson(), payload) as OptimizationResult;
      setResult(res);
      setError(null);
    } catch (e) {
      setError(String(e));
    }
  });

  const handleSetTier = (id: number, tier: PriorityTier) => {
    setPrefs((prev) => ({
      ...prev,
      focus: { ...prev.focus, [String(id)]: tier },
    }));
  };

  const handleBulkTier = (ids: number[], tier: PriorityTier) => {
    setPrefs((prev) => {
      const next = { ...prev.focus };
      for (const id of ids) next[String(id)] = tier;
      return { ...prev, focus: next };
    });
  };

  const handleUpdatePrefs = (patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  };

  const applyImportedJson = () => {
    setVillageJson(draftJson());
    setShowImport(false);
  };

  return (
    <div class="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header class="sticky top-0 z-30 backdrop-blur-xl bg-white/85 dark:bg-[#090d16]/85 border-b border-slate-200 dark:border-slate-800/80">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-2 sm:gap-4">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <Flame class="w-5 h-5 text-slate-950" />
            </div>
            <div class="min-w-0">
              <div class="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                ClashOptimizer
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400 hidden md:block">
                Strategic Town Hall & Helper-Aware Upgrade Optimizer
              </p>
            </div>
          </div>

          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* GitHub Star Link */}
            <a
              href="https://github.com/oivas000/ClashOptimizer"
              target="_blank"
              rel="noopener noreferrer"
              title="Star ClashOptimizer on GitHub"
              class="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Star class="w-4 h-4 text-amber-500 fill-amber-400" />
              <span class="hidden sm:inline">GitHub</span>
            </a>
            {/* Single-Icon Theme Switcher (cycles System -> Light -> Dark) */}
            <button
              onClick={() =>
                setTheme((m) => (m === 'system' ? 'light' : m === 'light' ? 'dark' : 'system'))
              }
              title={`Theme: ${theme()} (click to switch)`}
              aria-label={`Theme: ${theme()}`}
              class="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-amber-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <Show when={theme() === 'system'}>
                <Monitor class="w-4 h-4" />
              </Show>
              <Show when={theme() === 'light'}>
                <Sun class="w-4 h-4 text-amber-500" />
              </Show>
              <Show when={theme() === 'dark'}>
                <Moon class="w-4 h-4 text-amber-300" />
              </Show>
            </button>

            <button
              onClick={() =>
                setPrefs((prev) => ({ ...DEFAULT_PREFS, village_scope: prev.village_scope }))
              }
              title="Reset Focus"
              class="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw class="w-4 h-4" /> <span class="hidden sm:inline">Reset</span>
            </button>
            <button
              onClick={() => {
                setDraftJson(villageJson());
                setShowImport(true);
              }}
              class="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 cursor-pointer"
            >
              <Upload class="w-4 h-4" /> <span>Import</span> <span class="hidden sm:inline">Village JSON</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <Show when={error()}>
          <div class="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/40 p-4 text-rose-800 dark:text-rose-200 text-sm flex items-center gap-2">
            <AlertCircle class="w-5 h-5 shrink-0" />
            <span>{error()}</span>
          </div>
        </Show>

        <Show
          when={result()}
          fallback={
            <div class="rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-12 text-center text-base text-slate-500 dark:text-slate-400">
              Initializing Rust WASM optimizer...
            </div>
          }
        >
          {(res) => (
            <>
              {/* Village Mode Switcher: Both / Home Village Only / Builder Base Only */}
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="inline-flex rounded-xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 shadow-sm">
                  {(
                    [
                      { key: 'both', label: 'Both Villages' },
                      { key: 'home', label: 'Home Village Only' },
                      { key: 'builder', label: 'Builder Base Only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      onClick={() => handleUpdatePrefs({ village_scope: opt.key })}
                      class={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                        prefs().village_scope === opt.key
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <Show when={prefs().village_scope === 'both' && res().summary.builder_hall > 0}>
                  <div class="text-xs sm:text-sm font-mono text-slate-600 dark:text-slate-400">
                    TH {res().summary.town_hall} + BH {res().summary.builder_hall}
                  </div>
                </Show>
              </div>

              <VillageOverview result={res()} villageScope={prefs().village_scope} />

              <Show when={prefs().village_scope !== 'builder'}>
                <RushModePanel
                  rush={res().rush_comparison}
                  enabled={prefs().rush_mode_enabled}
                  onToggle={(val) => handleUpdatePrefs({ rush_mode_enabled: val })}
                />
              </Show>

              <FocusSelector
                tag={res().summary.tag}
                villageScope={prefs().village_scope}
                items={res().summary.catalog_items}
                prefs={prefs()}
                onSetTier={handleSetTier}
                onBulkTier={handleBulkTier}
                onUpdatePrefs={handleUpdatePrefs}
                onImportRules={(newPrefs) => setPrefs(newPrefs)}
              />

              <TimelineView tasks={res().tasks} summary={res().summary} prefs={prefs()} />
            </>
          )}
        </Show>
      </main>

      {/* Copyright Footer */}
      <footer class="border-t border-slate-200 dark:border-slate-800/80 py-4 text-center text-xs font-semibold tracking-wider text-slate-500 dark:text-slate-400">
        © 2027 SAVIO PRINCE
      </footer>

      {/* JSON Import Modal */}
      <Show when={showImport()}>
        <div class="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div class="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold text-slate-900 dark:text-white">Paste In-Game Village Export JSON</h3>
              <button
                onClick={() => setShowImport(false)}
                class="text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <textarea
              value={draftJson()}
              onInput={(e) => setDraftJson(e.currentTarget.value)}
              rows={12}
              class="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 p-3 text-sm font-mono text-slate-900 dark:text-slate-200 focus:outline-none focus:border-amber-500"
              placeholder='{"tag":"#...","buildings":[...]}'
            />
            <div class="flex justify-end gap-2">
              <button
                onClick={() => setShowImport(false)}
                class="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={applyImportedJson}
                class="px-4 py-2 rounded-xl text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Analyze Village
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}

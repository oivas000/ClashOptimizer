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
    '1000000': 'normal',
    '1000001': 'must_max',
    '1000002': 'skip',
    '1000003': 'normal',
    '1000004': 'skip',
    '1000005': 'normal',
    '1000006': 'skip',
    '1000007': 'skip',
    '1000009': 'skip',
    '1000011': 'normal',
    '1000012': 'skip',
    '1000013': 'skip',
    '1000014': 'skip',
    '1000015': 'skip',
    '1000019': 'skip',
    '1000020': 'skip',
    '1000021': 'skip',
    '1000023': 'skip',
    '1000024': 'normal',
    '1000026': 'skip',
    '1000027': 'skip',
    '1000028': 'skip',
    '1000029': 'skip',
    '1000032': 'skip',
    '1000040': 'skip',
    '1000041': 'normal',
    '1000043': 'normal',
    '1000044': 'normal',
    '1000045': 'normal',
    '1000048': 'normal',
    '1000050': 'normal',
    '1000051': 'normal',
    '1000054': 'normal',
    '1000055': 'normal',
    '1000056': 'normal',
    '1000058': 'normal',
    '1000059': 'skip',
    '1000067': 'skip',
    '1000068': 'skip',
    '1000070': 'skip',
    '1000071': 'skip',
    '1000072': 'skip',
    '1000077': 'skip',
    '1000079': 'skip',
    '1000081': 'normal',
    '1000084': 'skip',
    '1000085': 'skip',
    '1000086': 'skip',
    '1000089': 'skip',
    '1000106': 'skip',
    '4000000': 'skip',
    '4000001': 'skip',
    '4000002': 'skip',
    '4000003': 'skip',
    '4000004': 'skip',
    '4000005': 'skip',
    '4000006': 'skip',
    '4000007': 'skip',
    '4000008': 'skip',
    '4000009': 'skip',
    '4000010': 'skip',
    '4000011': 'skip',
    '4000012': 'skip',
    '4000013': 'skip',
    '4000015': 'skip',
    '4000017': 'skip',
    '4000022': 'skip',
    '4000023': 'skip',
    '4000024': 'skip',
    '4000031': 'skip',
    '4000032': 'must_max',
    '4000033': 'skip',
    '4000034': 'skip',
    '4000035': 'skip',
    '4000036': 'skip',
    '4000037': 'skip',
    '4000038': 'must_max',
    '4000041': 'skip',
    '4000042': 'skip',
    '4000053': 'skip',
    '4000058': 'skip',
    '4000059': 'normal',
    '4000065': 'normal',
    '4000082': 'skip',
    '4000097': 'skip',
    '4000123': 'skip',
    '12000000': 'skip',
    '12000001': 'skip',
    '12000002': 'skip',
    '12000005': 'skip',
    '12000006': 'skip',
    '12000008': 'skip',
    '12000016': 'skip',
    '12000020': 'skip',
    '26000000': 'skip',
    '26000001': 'normal',
    '26000002': 'skip',
    '26000003': 'skip',
    '26000005': 'normal',
    '26000009': 'skip',
    '26000010': 'skip',
    '26000011': 'skip',
    '26000016': 'skip',
    '26000017': 'skip',
    '26000028': 'skip',
    '26000035': 'skip',
    '26000053': 'skip',
    '26000070': 'skip',
    '28000000': 'skip',
    '28000001': 'normal',
    '28000002': 'normal',
    '28000003': 'must_max',
    '28000004': 'normal',
    '28000005': 'must_max',
    '28000006': 'skip',
    '28000007': 'normal',
    '73000000': 'skip',
    '73000001': 'skip',
    '73000002': 'skip',
    '73000003': 'skip',
    '73000004': 'normal',
    '73000007': 'skip',
    '73000008': 'skip',
    '73000009': 'skip',
    '73000010': 'normal',
    '73000011': 'skip',
    '73000016': 'normal',
  },
  gold_pass_discount: 0,
  rush_mode_enabled: false,
  cwl_hero_freeze: false,
  horizon_days: 90,
  sleep_enabled: true,
  sleep_start_min: 1380,
  sleep_end_min: 360,
  village_scope: 'both',
};

const PREFS_STORAGE_KEY = 'clashoptimizer_prefs_v1';
const VILLAGE_STORAGE_KEY = 'clashforge_village_v3';
const THEME_STORAGE_KEY = 'clashforge_theme_v1';
const ONBOARDED_STORAGE_KEY = 'clashoptimizer_onboarded_v1';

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

    // Prompt first-time users to import their own village JSON after 3 seconds
    try {
      const hasImportedOrSeen =
        localStorage.getItem(ONBOARDED_STORAGE_KEY) === '1' ||
        (localStorage.getItem(VILLAGE_STORAGE_KEY) !== null &&
          localStorage.getItem(VILLAGE_STORAGE_KEY) !== SAMPLE_VILLAGE_JSON);
      if (!hasImportedOrSeen) {
        const timer = window.setTimeout(() => {
          setDraftJson('');
          setShowImport(true);
        }, 3000);
        onCleanup(() => window.clearTimeout(timer));
      }
    } catch {}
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

  const markOnboarded = () => {
    try {
      localStorage.setItem(ONBOARDED_STORAGE_KEY, '1');
    } catch {}
  };

  const closeImportModal = () => {
    markOnboarded();
    setShowImport(false);
  };

  const applyImportedJson = () => {
    markOnboarded();
    if (draftJson().trim()) {
      setVillageJson(draftJson());
    }
    setShowImport(false);
  };

  return (
    <div class="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header class="sticky top-0 z-30 backdrop-blur-xl bg-white/85 dark:bg-[#090d16]/85 border-b border-slate-200 dark:border-slate-800/80">
        <div class="max-w-7xl mx-auto px-3 sm:px-6 min-h-16 py-2.5 min-[665px]:py-2 flex flex-col min-[665px]:flex-row min-[665px]:items-center justify-between gap-2 min-[665px]:gap-4">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <Flame class="w-5 h-5 text-slate-950" />
            </div>
            <div class="min-w-0">
              <div class="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white flex flex-row items-baseline gap-2 min-[665px]:max-[759px]:flex-col min-[665px]:max-[759px]:items-start min-[665px]:max-[759px]:gap-0">
                <span class="leading-tight whitespace-nowrap">ClashOptimizer</span>
                <span class="text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight whitespace-nowrap">
                  Clash of Clans
                </span>
              </div>
              <p class="text-xs text-slate-500 dark:text-slate-400 hidden lg:block">
                Strategic Town Hall & Helper-Aware Upgrade Optimizer
              </p>
            </div>
          </div>

          <div class="flex items-center justify-between min-[665px]:justify-end gap-1.5 sm:gap-2 w-full min-[665px]:w-auto shrink-0">
            {/* GitHub Star Link */}
            <a
              href="https://github.com/oivas000/ClashOptimizer"
              target="_blank"
              rel="noopener noreferrer"
              title="Star ClashOptimizer on GitHub"
              class="h-9 flex-1 min-[665px]:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <Star class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 fill-amber-400 shrink-0" />
              <span>GitHub</span>
            </a>
            {/* Single-Icon Theme Switcher (cycles System -> Light -> Dark) */}
            <button
              onClick={() =>
                setTheme((m) => (m === 'system' ? 'light' : m === 'light' ? 'dark' : 'system'))
              }
              title={`Theme: ${theme()} (click to switch)`}
              aria-label={`Theme: ${theme()}`}
              class="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-amber-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer transition-colors"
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
              class="h-9 flex-1 min-[665px]:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <RotateCcw class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> <span>Reset</span>
            </button>
            <button
              onClick={() => {
                setDraftJson(villageJson());
                setShowImport(true);
              }}
              class="h-9 flex-1 min-[665px]:flex-none inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 shadow-md shadow-amber-500/20 cursor-pointer transition-colors"
            >
              <Upload class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" /> <span>Import</span> <span class="hidden min-[665px]:inline">Village JSON</span>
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
            <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-12 text-center shadow-sm">
              <div class="inline-flex items-center gap-3 text-base font-semibold text-slate-700 dark:text-slate-200">
                <span class="w-4 h-4 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
                Loading ClashOptimizer engine...
              </div>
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
              <h3 class="text-lg font-bold text-slate-900 dark:text-white">Import Your Village Export JSON</h3>
              <button
                onClick={closeImportModal}
                class="text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div class="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 space-y-1">
              <div class="font-bold text-amber-800 dark:text-amber-300">How to get your Village JSON:</div>
              <ol class="list-decimal list-inside space-y-0.5">
                <li>
                  Open <strong>Clash of Clans</strong> → <strong>Settings (Gear)</strong> → <strong>More Settings</strong>.
                </li>
                <li>
                  Scroll down to <strong>Data Export</strong> and tap <strong>Copy</strong>.
                </li>
                <li>
                  Paste the copied JSON below and click <strong>Analyze Village</strong>.
                </li>
              </ol>
            </div>

            <textarea
              value={draftJson()}
              onInput={(e) => setDraftJson(e.currentTarget.value)}
              rows={10}
              class="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 p-3 text-sm font-mono text-slate-900 dark:text-slate-200 focus:outline-none focus:border-amber-500"
              placeholder='Paste your Clash of Clans export JSON here, e.g. {"tag":"#...","buildings":[...]}'
            />
            <div class="flex justify-end gap-2">
              <button
                onClick={closeImportModal}
                class="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                Use Sample Instead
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

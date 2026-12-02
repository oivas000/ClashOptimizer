import { For, Show } from 'solid-js';
import { Castle, Hammer, Clock, Sparkles, AlertTriangle, CheckCircle2, Wrench, FlaskConical, Crown } from 'lucide-solid';
import type { OptimizationResult, VillageScope } from '../types';
import { formatDuration } from '../utils/format';

interface Props {
  result: OptimizationResult;
  villageScope: VillageScope;
}

export function VillageOverview(props: Props) {
  const s = () => props.result.summary;
  const showHome = () => props.villageScope !== 'builder';
  const showBB = () => props.villageScope !== 'home' && s().builder_hall > 0;

  const bbIdle = () => Math.max(0, s().bb_total_builders - s().bb_busy_builders);
  const bbHeroes = () => s().catalog_items.filter((i) => i.village === 'builder' && i.category === 'hero');
  const bbActiveLab = () => s().active_upgrades.filter((u) => u.queue === 'bb_lab');
  const homeActiveLabAndPets = () =>
    s().active_upgrades.filter((u) => u.queue === 'lab' || u.queue === 'pet');

  return (
    <div class="space-y-4">
      {/* HOME VILLAGE KPI CARDS */}
      <Show when={showHome()}>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Town Hall Card */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-amber-300 dark:border-amber-500/25 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400/90">
                Town Hall
              </span>
              <Castle class="w-5 h-5 text-amber-500 dark:text-amber-400" />
            </div>
            <div class="mt-2 flex items-baseline gap-2">
              <span class="text-3xl font-extrabold text-slate-900 dark:text-white">TH {s().town_hall}</span>
              <span class="text-sm font-mono text-slate-500 dark:text-slate-400">{s().tag}</span>
            </div>
            <p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Hero Hall Lv {s().hero_hall_lvl} · Lab Lv {s().lab_lvl} · Pet House Lv {s().pet_house_lvl}
            </p>
          </div>

          {/* Home Builders Card */}
          <div
            class={`rounded-2xl bg-white dark:bg-slate-900/80 border p-4 shadow-sm dark:shadow-lg dark:shadow-black/30 ${
              s().idle_builders > 0
                ? 'border-rose-400 dark:border-rose-500/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Home Builders
              </span>
              <Hammer
                class={`w-5 h-5 ${
                  s().idle_builders > 0
                    ? 'text-rose-500 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            </div>
            <div class="mt-2 flex items-baseline gap-2">
              <span class="text-3xl font-extrabold text-slate-900 dark:text-white">
                {s().busy_builders}/{s().total_builders}
              </span>
              <span class="text-sm font-medium text-slate-500 dark:text-slate-400">busy</span>
            </div>
            <Show
              when={s().idle_builders > 0}
              fallback={
                <p class="mt-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium">All builders active</p>
              }
            >
              <p class="mt-2 text-sm text-rose-600 dark:text-rose-400 font-semibold">
                {s().idle_builders} builder idle right now!
              </p>
            </Show>
          </div>

          {/* Next TH ETA Card */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                TH {s().town_hall + 1} Ready In
              </span>
              <Clock class="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </div>
            <div class="mt-2">
              <span class="text-3xl font-extrabold font-mono text-slate-900 dark:text-white">
                {props.result.th_ready_sec !== null ? formatDuration(props.result.th_ready_sec) : 'Beyond Horizon'}
              </span>
            </div>
            <Show
              when={props.result.th_blockers.length > 0}
              fallback={
                <p class="mt-2 text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 class="w-4 h-4" /> Prerequisites clear in plan
                </p>
              }
            >
              <p class="mt-2 text-sm text-amber-700 dark:text-amber-300/90 flex items-center gap-1.5 truncate">
                <AlertTriangle class="w-4 h-4 shrink-0" /> {props.result.th_blockers[0]}
              </p>
            </Show>
          </div>

          {/* Active Lab & Pet House */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-fuchsia-600 dark:text-fuchsia-400/90">
                Lab & Pets
              </span>
              <Sparkles class="w-5 h-5 text-fuchsia-500 dark:text-fuchsia-400" />
            </div>
            <div class="mt-2 space-y-1.5">
              <Show
                when={homeActiveLabAndPets().length > 0}
                fallback={<p class="text-sm text-slate-500 dark:text-slate-400">No active Lab/Pet upgrades</p>}
              >
                <For each={homeActiveLabAndPets()}>
                  {(u) => (
                    <div class="flex items-center justify-between text-sm">
                      <span class="text-slate-800 dark:text-slate-200 font-medium truncate">
                        {u.name}{' '}
                        <span class="text-slate-500 dark:text-slate-400">
                          {u.from_lvl}→{u.to_lvl}
                        </span>
                      </span>
                      <span class="font-mono text-fuchsia-600 dark:text-fuchsia-300 shrink-0 ml-2">
                        {formatDuration(u.remaining_sec)}
                      </span>
                    </div>
                  )}
                </For>
              </Show>
            </div>
          </div>
        </div>
      </Show>

      {/* BUILDER BASE KPI CARDS */}
      <Show when={showBB()}>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Builder Hall Card */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-cyan-300 dark:border-cyan-500/30 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                Builder Hall
              </span>
              <Wrench class="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div class="mt-2 flex items-baseline gap-2">
              <span class="text-3xl font-extrabold text-slate-900 dark:text-white">BH {s().builder_hall}</span>
              <span class="text-sm font-mono text-slate-500 dark:text-slate-400">{s().tag}</span>
            </div>
            <p class="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Star Lab Lv {s().star_lab_lvl} · {s().bb_total_builders} BB Builders
            </p>
          </div>

          {/* BB Builders Card */}
          <div
            class={`rounded-2xl bg-white dark:bg-slate-900/80 border p-4 shadow-sm dark:shadow-lg dark:shadow-black/30 ${
              bbIdle() > 0
                ? 'border-rose-400 dark:border-rose-500/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                BB Builders
              </span>
              <Hammer
                class={`w-5 h-5 ${
                  bbIdle() > 0 ? 'text-rose-500 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            </div>
            <div class="mt-2 flex items-baseline gap-2">
              <span class="text-3xl font-extrabold text-slate-900 dark:text-white">
                {s().bb_busy_builders}/{s().bb_total_builders}
              </span>
              <span class="text-sm font-medium text-slate-500 dark:text-slate-400">busy</span>
            </div>
            <Show
              when={bbIdle() > 0}
              fallback={
                <p class="mt-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium">All BB builders active</p>
              }
            >
              <p class="mt-2 text-sm text-rose-600 dark:text-rose-400 font-semibold">
                {bbIdle()} BB builder{bbIdle() > 1 ? 's' : ''} idle right now!
              </p>
            </Show>
          </div>

          {/* Star Lab Card */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                Star Lab
              </span>
              <FlaskConical class="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>
            <div class="mt-2 space-y-1.5">
              <Show
                when={bbActiveLab().length > 0}
                fallback={<p class="text-sm text-slate-500 dark:text-slate-400">Star Lab idle</p>}
              >
                <For each={bbActiveLab()}>
                  {(u) => (
                    <div class="flex items-center justify-between text-sm">
                      <span class="text-slate-800 dark:text-slate-200 font-medium truncate">
                        {u.name}{' '}
                        <span class="text-slate-500 dark:text-slate-400">
                          {u.from_lvl}→{u.to_lvl}
                        </span>
                      </span>
                      <span class="font-mono text-cyan-600 dark:text-cyan-300 shrink-0 ml-2">
                        {formatDuration(u.remaining_sec)}
                      </span>
                    </div>
                  )}
                </For>
              </Show>
            </div>
          </div>

          {/* BB Heroes Card */}
          <div class="rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-lg dark:shadow-black/30">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                BB Heroes
              </span>
              <Crown class="w-5 h-5 text-blue-500 dark:text-blue-400" />
            </div>
            <div class="mt-2 space-y-1.5">
              <For each={bbHeroes()}>
                {(h) => (
                  <div class="flex items-center justify-between text-sm">
                    <span class="text-slate-800 dark:text-slate-200 font-medium truncate">{h.name}</span>
                    <span class="font-mono text-blue-600 dark:text-blue-300">
                      Lv {h.levels[0] ?? 0} / {h.max_lvl}
                    </span>
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </Show>

      {/* Helpers Availability & Timings (Home Village only) */}
      <Show when={showHome()}>
        <div class="rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200 dark:border-slate-800/90 p-4 shadow-sm">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              Helper Hut Availability & Boost Targets
            </h3>
            <span class="text-sm text-slate-500 dark:text-slate-400">23h cooldown · 1h boost window</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <For each={s().helpers}>
              {(h) => {
                const pct = () => Math.max(0, Math.min(100, Math.round(((82800 - h.cooldown_sec) / 82800) * 100)));
                return (
                  <div class="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5">
                    <div class="flex items-center justify-between">
                      <div>
                        <div class="text-base font-semibold text-slate-900 dark:text-white">{h.name}</div>
                        <div class="text-sm text-slate-500 dark:text-slate-400">
                          Level {h.lvl} · {h.role}
                        </div>
                      </div>
                      <span
                        class={`px-2.5 py-0.5 rounded-full text-sm font-mono font-semibold border ${
                          h.available_now
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                            : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-slate-800 dark:text-amber-300 dark:border-slate-700'
                        }`}
                      >
                        {h.available_now ? 'READY' : formatDuration(h.cooldown_sec)}
                      </span>
                    </div>
                    <div class="mt-2.5 h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                        style={{ width: `${pct()}%` }}
                      />
                    </div>
                    <Show when={h.recommended_target}>
                      <div class="mt-2 text-sm text-slate-600 dark:text-slate-400 truncate">
                        Next target:{' '}
                        <span class="text-slate-900 dark:text-slate-200 font-medium">{h.recommended_target}</span>
                      </div>
                    </Show>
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

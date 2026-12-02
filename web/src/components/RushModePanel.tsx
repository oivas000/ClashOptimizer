import { Show } from 'solid-js';
import { Zap } from 'lucide-solid';
import type { RushComparison } from '../types';
import { formatDuration } from '../utils/format';

interface Props {
  rush: RushComparison;
  enabled: boolean;
  onToggle: (val: boolean) => void;
}

export function RushModePanel(props: Props) {
  return (
    <Show when={props.rush.rush_mode_beneficial}>
      <div class="rounded-2xl bg-gradient-to-r from-amber-100 via-orange-50 to-white dark:from-amber-500/15 dark:via-orange-500/10 dark:to-slate-900 border border-amber-300 dark:border-amber-500/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div class="space-y-1">
          <div class="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-base">
            <Zap class="w-4 h-4 fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400" />
            Town Hall Rush Optimization Available — Save {formatDuration(props.rush.time_saved_sec)}
          </div>
          <p class="text-sm text-slate-700 dark:text-slate-300">
            Deferring non-prerequisite <span class="text-fuchsia-700 dark:text-fuchsia-300 font-semibold">Must Max</span>{' '}
            items ({props.rush.deferred_items.slice(0, 4).join(', ')}
            {props.rush.deferred_items.length > 4 ? ` +${props.rush.deferred_items.length - 4} more` : ''}) until
            after Town Hall starts moves your TH upgrade from{' '}
            <span class="font-mono font-semibold text-slate-900 dark:text-white">
              {props.rush.focus_th_ready_sec !== null ? formatDuration(props.rush.focus_th_ready_sec) : 'N/A'}
            </span>{' '}
            to{' '}
            <span class="font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
              {props.rush.rush_th_ready_sec !== null ? formatDuration(props.rush.rush_th_ready_sec) : 'N/A'}
            </span>
            .
          </p>
        </div>

        <button
          onClick={() => props.onToggle(!props.enabled)}
          class={`px-4 py-2 rounded-xl text-sm font-bold transition-all shrink-0 cursor-pointer border ${
            props.enabled
              ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20'
              : 'bg-white dark:bg-slate-900/90 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500/40 hover:bg-amber-50 dark:hover:bg-amber-500/20'
          }`}
        >
          {props.enabled ? 'TH Rush Mode: ON' : 'Enable TH Rush Mode'}
        </button>
      </div>
    </Show>
  );
}

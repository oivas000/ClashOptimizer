export type PriorityTier = 'must_max' | 'normal' | 'skip';
export type VillageScope = 'both' | 'home' | 'builder';

export interface UserPreferences {
  focus: Record<string, PriorityTier>;
  gold_pass_discount: number;
  rush_mode_enabled: boolean;
  cwl_hero_freeze: boolean;
  horizon_days: number;
  sleep_enabled: boolean;
  sleep_start_min: number;
  sleep_end_min: number;
  now_unix_sec?: number;
  local_offset_min?: number;
  village_scope: VillageScope;
}

export interface ActiveUpgradeInfo {
  id: number;
  name: string;
  queue: string;
  from_lvl: number;
  to_lvl: number;
  remaining_sec: number;
  helper_assigned: boolean;
  helper_recurrent: boolean;
}

export interface HelperStatus {
  id: number;
  name: string;
  role: string;
  lvl: number;
  cooldown_sec: number;
  available_now: boolean;
  recommended_target: string | null;
}

export interface CatalogItemStatus {
  id: number;
  name: string;
  village: string;
  category: string;
  queue: string;
  levels: number[];
  upgrading_count: number;
  max_lvl: number;
}

export interface VillageSummary {
  tag: string;
  town_hall: number;
  total_builders: number;
  busy_builders: number;
  idle_builders: number;
  hero_hall_lvl: number;
  lab_lvl: number;
  pet_house_lvl: number;
  builder_hall: number;
  bb_total_builders: number;
  bb_busy_builders: number;
  star_lab_lvl: number;
  clock_tower_lvl: number;
  active_upgrades: ActiveUpgradeInfo[];
  helpers: HelperStatus[];
  catalog_items: CatalogItemStatus[];
}

export interface ScheduledTask {
  step_index: number;
  lane: string;
  entity_id: number;
  name: string;
  village: string;
  category: string;
  from_lvl: number;
  to_lvl: number;
  start_sec: number;
  end_sec: number;
  cost: number;
  resource: string;
  reason: string;
  is_merge: boolean;
  helper_boost_sec: number;
  finishes_during_sleep: boolean;
}

export interface RushComparison {
  focus_th_ready_sec: number | null;
  rush_th_ready_sec: number | null;
  time_saved_sec: number;
  rush_mode_beneficial: boolean;
  deferred_items: string[];
}

export interface OptimizationResult {
  summary: VillageSummary;
  tasks: ScheduledTask[];
  th_ready_sec: number | null;
  th_blockers: string[];
  rush_comparison: RushComparison;
}

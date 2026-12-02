use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Deserialize)]
pub struct RawVillageExport {
    pub tag: Option<String>,
    pub timestamp: Option<u64>,
    #[serde(default)]
    pub helpers: Vec<RawHelper>,
    #[serde(default)]
    pub buildings: Vec<RawItem>,
    #[serde(default)]
    pub traps: Vec<RawItem>,
    #[serde(default)]
    pub units: Vec<RawItem>,
    #[serde(default)]
    pub spells: Vec<RawItem>,
    #[serde(default)]
    pub heroes: Vec<RawItem>,
    #[serde(default)]
    pub pets: Vec<RawItem>,
    #[serde(default)]
    pub buildings2: Vec<RawItem>,
    #[serde(default)]
    pub traps2: Vec<RawItem>,
    #[serde(default)]
    pub units2: Vec<RawItem>,
    #[serde(default)]
    pub heroes2: Vec<RawItem>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RawHelper {
    pub data: u64,
    pub lvl: u32,
    #[serde(default)]
    pub helper_cooldown: u64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RawItem {
    pub data: u64,
    #[serde(default)]
    pub lvl: u32,
    #[serde(default = "default_cnt")]
    pub cnt: u32,
    pub timer: Option<u64>,
    pub helper_timer: Option<u64>,
    #[serde(default)]
    pub helper_recurrent: bool,
}

fn default_cnt() -> u32 {
    1
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PriorityTier {
    MustMax,
    Normal,
    Skip,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UserPreferences {
    /// Map of entity ID (as string or u64) -> PriorityTier
    #[serde(default)]
    pub focus: HashMap<String, PriorityTier>,
    #[serde(default)]
    pub gold_pass_discount: u32, // 0, 10, 15, 20
    #[serde(default)]
    pub rush_mode_enabled: bool,
    #[serde(default)]
    pub cwl_hero_freeze: bool,
    #[serde(default = "default_horizon_days")]
    pub horizon_days: u32,
    #[serde(default)]
    pub sleep_enabled: bool,
    #[serde(default = "default_sleep_start")]
    pub sleep_start_min: u32, // minutes from 00:00 local time (e.g. 23*60 = 1380)
    #[serde(default = "default_sleep_end")]
    pub sleep_end_min: u32, // minutes from 00:00 local time (e.g. 7*60 = 420)
    #[serde(default)]
    pub now_unix_sec: u64,
    #[serde(default)]
    pub local_offset_min: i32, // JS -getTimezoneOffset() (e.g. +330 for IST)
    #[serde(default = "default_village_scope")]
    pub village_scope: String, // "both", "home", "builder"
}

fn default_village_scope() -> String {
    "both".to_string()
}

fn default_sleep_start() -> u32 {
    23 * 60
}

fn default_sleep_end() -> u32 {
    7 * 60
}

fn default_horizon_days() -> u32 {
    45
}

#[derive(Debug, Clone, Serialize)]
pub struct VillageSummary {
    pub tag: String,
    pub town_hall: u32,
    pub total_builders: u32,
    pub busy_builders: u32,
    pub idle_builders: u32,
    pub hero_hall_lvl: u32,
    pub lab_lvl: u32,
    pub pet_house_lvl: u32,
    pub builder_hall: u32,
    pub bb_total_builders: u32,
    pub bb_busy_builders: u32,
    pub star_lab_lvl: u32,
    pub clock_tower_lvl: u32,
    pub active_upgrades: Vec<ActiveUpgradeInfo>,
    pub helpers: Vec<HelperStatus>,
    pub catalog_items: Vec<CatalogItemStatus>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ActiveUpgradeInfo {
    pub id: u64,
    pub name: String,
    pub queue: String,
    pub from_lvl: u32,
    pub to_lvl: u32,
    pub remaining_sec: u64,
    pub helper_assigned: bool,
    pub helper_recurrent: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct HelperStatus {
    pub id: u64,
    pub name: String,
    pub role: String,
    pub lvl: u32,
    pub cooldown_sec: u64,
    pub available_now: bool,
    pub recommended_target: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CatalogItemStatus {
    pub id: u64,
    pub name: String,
    pub village: String,
    pub category: String,
    pub queue: String,
    pub levels: Vec<u32>,
    pub upgrading_count: u32,
    pub max_lvl: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct ScheduledTask {
    pub step_index: usize,
    pub lane: String, // "Builder 1", "BB Builder 1", "Laboratory", "Star Lab", "Pet House"
    pub entity_id: u64,
    pub name: String,
    pub village: String,
    pub category: String,
    pub from_lvl: u32,
    pub to_lvl: u32,
    pub start_sec: u64,
    pub end_sec: u64,
    pub cost: u64,
    pub resource: String,
    pub reason: String, // "TH Prerequisite", "Merge", "Focus (Must Max)", "Focus (Normal)", "Active"
    pub is_merge: bool,
    pub helper_boost_sec: u64,
    pub finishes_during_sleep: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct RushComparison {
    pub focus_th_ready_sec: Option<u64>,
    pub rush_th_ready_sec: Option<u64>,
    pub time_saved_sec: u64,
    pub rush_mode_beneficial: bool,
    pub deferred_items: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OptimizationResult {
    pub summary: VillageSummary,
    pub tasks: Vec<ScheduledTask>,
    pub th_ready_sec: Option<u64>,
    pub th_blockers: Vec<String>,
    pub rush_comparison: RushComparison,
}

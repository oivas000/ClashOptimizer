use serde::Deserialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Deserialize)]
pub struct GameData {
    pub helpers: HashMap<String, HelperDef>,
    pub merges: Vec<MergeRecipe>,
    pub th_requirements: HashMap<String, ThRequirement>,
    pub entities: HashMap<String, EntityDef>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HelperDef {
    pub name: String,
    pub role: String,
    pub cooldown_sec: u64,
    pub active_sec: u64,
    pub max_lvl: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MergeRecipe {
    pub id: String,
    pub result_id: u64,
    pub result_name: String,
    pub min_th: u32,
    pub cost: u64,
    pub resource: String,
    pub time_sec: u64,
    pub consumes: Vec<MergeConsume>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MergeConsume {
    pub id: u64,
    pub lvl: u32,
    pub count: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ThRequirement {
    pub next_th: u32,
    pub th_upgrade_cost: u64,
    pub th_upgrade_resource: String,
    pub th_upgrade_time_sec: u64,
    #[serde(default)]
    pub required_merges: Vec<RequiredMerge>,
    #[serde(default)]
    pub required_buildings: Vec<RequiredBuilding>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RequiredMerge {
    pub merge_id: String,
    pub count: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RequiredBuilding {
    pub id: u64,
    pub min_lvl: u32,
    pub count: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct EntityDef {
    pub name: String,
    #[serde(default = "default_village")]
    pub village: String,
    pub category: String,
    pub queue: String,
    pub resource: String,
    pub max_lvl_th18: u32,
    pub default_cost: u64,
    pub default_time_sec: u64,
    #[serde(default)]
    pub levels: HashMap<String, LevelStats>,
}

fn default_village() -> String {
    "home".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct LevelStats {
    pub cost: u64,
    pub time_sec: u64,
    #[serde(default)]
    pub req_th: u32,
}

pub fn load_game_data() -> GameData {
    let raw = include_str!("../data/game_data.json");
    serde_json::from_str(raw).expect("valid embedded game_data.json")
}

impl EntityDef {
    pub fn stats_for_level(&self, target_lvl: u32, gold_pass_discount: u32) -> (u64, u64) {
        let (base_cost, base_time) = if let Some(stats) = self.levels.get(&target_lvl.to_string()) {
            (stats.cost, stats.time_sec)
        } else {
            (self.default_cost, self.default_time_sec)
        };
        let factor = 100u64.saturating_sub(gold_pass_discount.min(20) as u64);
        let cost = (base_cost * factor) / 100;
        let time = (base_time * factor) / 100;
        (cost, time.max(60))
    }
}

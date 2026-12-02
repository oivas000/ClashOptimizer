use crate::model::{HelperStatus, RawVillageExport};
use crate::rules::GameData;

#[derive(Debug, Clone)]
pub struct HelperSimState {
    pub id: u64,
    pub name: String,
    pub role: String,
    pub lvl: u32,
    pub next_ready_sec: u64,
    pub active_sec: u64,
    pub cooldown_sec: u64,
}

impl HelperSimState {
    /// How many seconds of progress this helper shaves off per 24h cycle
    pub fn boost_per_cycle_sec(&self) -> u64 {
        if self.lvl == 0 || self.active_sec == 0 {
            0
        } else {
            (self.lvl as u64) * 3600
        }
    }

    pub fn cycle_period_sec(&self) -> u64 {
        self.active_sec + self.cooldown_sec
    }
}

pub fn parse_helpers(raw: &RawVillageExport, game: &GameData) -> Vec<HelperSimState> {
    let mut out = Vec::new();
    for h in &raw.helpers {
        let key = h.data.to_string();
        if let Some(def) = game.helpers.get(&key) {
            out.push(HelperSimState {
                id: h.data,
                name: def.name.clone(),
                role: def.role.clone(),
                lvl: h.lvl,
                next_ready_sec: h.helper_cooldown,
                active_sec: def.active_sec,
                cooldown_sec: if def.cooldown_sec > 0 { def.cooldown_sec } else { 82800 },
            });
        }
    }
    out
}

pub fn build_helper_statuses(
    helpers: &[HelperSimState],
    builder_target: Option<String>,
    lab_target: Option<String>,
) -> Vec<HelperStatus> {
    helpers
        .iter()
        .map(|h| {
            let recommended_target = match h.role.as_str() {
                "builder" => builder_target.clone(),
                "lab" => lab_target.clone(),
                _ => Some("Convert excess Gold/Elixir/DE as needed".to_string()),
            };
            HelperStatus {
                id: h.id,
                name: h.name.clone(),
                role: h.role.clone(),
                lvl: h.lvl,
                cooldown_sec: h.next_ready_sec,
                available_now: h.next_ready_sec == 0,
                recommended_target,
            }
        })
        .collect()
}

pub mod helpers;
pub mod model;
pub mod rules;
pub mod scheduler;

use crate::model::{OptimizationResult, RawVillageExport, UserPreferences};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn analyze_village_json(village_json: &str, prefs_js: JsValue) -> Result<JsValue, JsValue> {
    let raw: RawVillageExport = serde_json::from_str(village_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid village JSON: {}", e)))?;

    let prefs: UserPreferences = if prefs_js.is_undefined() || prefs_js.is_null() {
        UserPreferences {
            focus: Default::default(),
            gold_pass_discount: 0,
            rush_mode_enabled: false,
            cwl_hero_freeze: false,
            horizon_days: 45,
            sleep_enabled: false,
            sleep_start_min: 23 * 60,
            sleep_end_min: 7 * 60,
            now_unix_sec: 0,
            local_offset_min: 0,
            village_scope: "both".to_string(),
        }
    } else {
        serde_wasm_bindgen::from_value(prefs_js)
            .map_err(|e| JsValue::from_str(&format!("Invalid preferences: {}", e)))?
    };

    let result: OptimizationResult = scheduler::analyze_and_optimize(&raw, &prefs);
    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::PriorityTier;
    use std::collections::HashMap;

    const SAMPLE_VILLAGE: &str = r##"{
      "tag": "#PQ9YVCCGY",
      "timestamp": 1796146800,
      "helpers": [
        {"data": 93000000, "lvl": 1, "helper_cooldown": 47470},
        {"data": 93000001, "lvl": 1, "helper_cooldown": 47470},
        {"data": 93000002, "lvl": 1, "helper_cooldown": 47470}
      ],
      "buildings": [
        {"data": 1000011, "lvl": 13, "timer": 92553},
        {"data": 1000011, "lvl": 14, "timer": 171432},
        {"data": 1000005, "lvl": 15, "timer": 116879},
        {"data": 1000011, "lvl": 13, "timer": 21485},
        {"data": 1000011, "lvl": 14, "timer": 171437},
        {"data": 1000000, "lvl": 12, "cnt": 4},
        {"data": 1000001, "lvl": 18, "cnt": 1},
        {"data": 1000005, "lvl": 15, "cnt": 1},
        {"data": 1000005, "lvl": 16, "cnt": 2},
        {"data": 1000007, "lvl": 16, "cnt": 1},
        {"data": 1000011, "lvl": 1, "cnt": 1},
        {"data": 1000011, "lvl": 10, "cnt": 1},
        {"data": 1000014, "lvl": 13, "cnt": 1},
        {"data": 1000015, "lvl": 3, "cnt": 2},
        {"data": 1000015, "lvl": 4, "cnt": 3},
        {"data": 1000064, "lvl": 1, "cnt": 1},
        {"data": 1000068, "lvl": 11, "cnt": 1},
        {"data": 1000071, "lvl": 9, "cnt": 1}
      ],
      "units": [
        {"data": 4000059, "lvl": 8, "timer": 504158, "helper_timer": 2838, "helper_recurrent": true}
      ],
      "heroes": [
        {"data": 28000000, "lvl": 47},
        {"data": 28000001, "lvl": 57},
        {"data": 28000002, "lvl": 47},
        {"data": 28000004, "lvl": 27},
        {"data": 28000006, "lvl": 45},
        {"data": 28000007, "lvl": 2}
      ],
      "pets": [
        {"data": 73000010, "lvl": 2, "timer": 159068}
      ]
    }"##;

    #[test]
    fn test_parse_and_merge_scheduling() {
        let raw: RawVillageExport = serde_json::from_str(SAMPLE_VILLAGE).unwrap();
        let mut focus = HashMap::new();
        focus.insert("1000000".to_string(), PriorityTier::MustMax); // Army Camp
        focus.insert("28000001".to_string(), PriorityTier::MustMax); // Queen
        focus.insert("28000002".to_string(), PriorityTier::MustMax); // Warden

        let prefs = UserPreferences {
            focus,
            gold_pass_discount: 0,
            rush_mode_enabled: false,
            cwl_hero_freeze: false,
            horizon_days: 90,
            sleep_enabled: true,
            sleep_start_min: 23 * 60,
            sleep_end_min: 7 * 60,
            now_unix_sec: 1796150000,
            local_offset_min: 330,
            village_scope: "both".to_string(),
        };

        let res = scheduler::analyze_and_optimize(&raw, &prefs);
        assert_eq!(res.summary.tag, "#PQ9YVCCGY");
        assert_eq!(res.summary.town_hall, 18);
        assert_eq!(res.summary.total_builders, 6);
        assert_eq!(res.summary.busy_builders, 5);
        assert_eq!(res.summary.idle_builders, 1);
        assert_eq!(res.summary.helpers.len(), 3);

        // Must schedule 2 Super Wizard Tower merges and then Town Hall 18 -> 19
        let merge_count = res.tasks.iter().filter(|t| t.is_merge).count();
        assert_eq!(merge_count, 2, "Should schedule 2 Super Wizard Tower merges");
        assert!(res.th_ready_sec.is_some(), "Town Hall 19 should be scheduled");
    }
}

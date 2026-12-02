use crate::helpers::{build_helper_statuses, parse_helpers, HelperSimState};
use crate::model::{
    ActiveUpgradeInfo, CatalogItemStatus, OptimizationResult, PriorityTier, RawItem,
    RawVillageExport, RushComparison, ScheduledTask, UserPreferences, VillageSummary,
};
use crate::rules::{load_game_data, GameData, MergeRecipe};
use std::collections::BTreeMap;

#[derive(Debug, Clone)]
struct InstanceState {
    id: u64,
    lvl: u32,
    busy_until: Option<u64>,
    reserved_for_merge: bool,
}

#[derive(Debug, Clone)]
struct SimOutcome {
    tasks: Vec<ScheduledTask>,
    th_ready_sec: Option<u64>,
    th_blockers: Vec<String>,
    recommended_builder_helper_target: Option<String>,
    recommended_lab_helper_target: Option<String>,
}

pub fn analyze_and_optimize(raw: &RawVillageExport, prefs: &UserPreferences) -> OptimizationResult {
    let game = load_game_data();
    let helpers = parse_helpers(raw, &game);
    let (instances, summary_base) = parse_village_instances(raw, &game);

    // Run Focus-first simulation
    let focus_sim = run_simulation(&instances, &helpers, &game, prefs, false);
    // Run Pure TH Rush simulation to detect if extra TH-rush optimizations exist
    let rush_sim = run_simulation(&instances, &helpers, &game, prefs, true);

    let (focus_th, rush_th) = (focus_sim.th_ready_sec, rush_sim.th_ready_sec);
    let time_saved_sec = match (focus_th, rush_th) {
        (Some(f), Some(r)) if f > r => f - r,
        (None, Some(_)) => 1,
        _ => 0,
    };
    let rush_mode_beneficial = time_saved_sec > 0;

    // Identify which MustMax items were deferred in Rush Mode
    let mut deferred_items = Vec::new();
    if rush_mode_beneficial {
        for (id_str, tier) in &prefs.focus {
            if *tier == PriorityTier::MustMax {
                if let Some(def) = game.entities.get(id_str) {
                    if def.queue == "builder" && def.id_is_not_prereq(&game, summary_base.town_hall) {
                        deferred_items.push(def.name.clone());
                    }
                }
            }
        }
        deferred_items.sort();
        deferred_items.dedup();
    }

    let chosen = if prefs.rush_mode_enabled && rush_mode_beneficial {
        rush_sim
    } else {
        focus_sim
    };

    let helper_statuses = build_helper_statuses(
        &helpers,
        chosen.recommended_builder_helper_target.clone(),
        chosen.recommended_lab_helper_target.clone(),
    );

    let mut summary = summary_base;
    summary.helpers = helper_statuses;

    OptimizationResult {
        summary,
        tasks: chosen.tasks,
        th_ready_sec: chosen.th_ready_sec,
        th_blockers: chosen.th_blockers,
        rush_comparison: RushComparison {
            focus_th_ready_sec: focus_th,
            rush_th_ready_sec: rush_th,
            time_saved_sec,
            rush_mode_beneficial,
            deferred_items,
        },
    }
}

trait PrereqExt {
    fn id_is_not_prereq(&self, _game: &GameData, _th: u32) -> bool;
}

impl PrereqExt for crate::rules::EntityDef {
    fn id_is_not_prereq(&self, _game: &GameData, _th: u32) -> bool {
        self.name != "Wizard Tower" && self.name != "Super Wizard Tower" && self.name != "Town Hall"
    }
}

fn parse_village_instances(
    raw: &RawVillageExport,
    game: &GameData,
) -> (Vec<InstanceState>, VillageSummary) {
    let mut instances = Vec::new();
    let mut active_upgrades = Vec::new();

    let mut town_hall = 1u32;
    let mut total_builders = 0u32;
    let mut busy_builders = 0u32;
    let mut hero_hall_lvl = 1u32;
    let mut lab_lvl = 1u32;
    let mut pet_house_lvl = 0u32;

    let mut builder_hall = 0u32;
    let mut has_otto = false;
    let mut has_bob_control = false;
    let mut bb_busy_builders = 0u32;
    let mut star_lab_lvl = 0u32;
    let mut clock_tower_lvl = 0u32;

    let all_groups: [(&[RawItem], &str); 10] = [
        (&raw.buildings, "builder"),
        (&raw.traps, "builder"),
        (&raw.heroes, "builder"),
        (&raw.units, "lab"),
        (&raw.spells, "lab"),
        (&raw.pets, "pet"),
        (&raw.buildings2, "bb_builder"),
        (&raw.traps2, "bb_builder"),
        (&raw.heroes2, "bb_builder"),
        (&raw.units2, "bb_lab"),
    ];

    let mut grouped: BTreeMap<u64, (Vec<u32>, u32)> = BTreeMap::new();

    for (items, default_queue) in all_groups {
        for item in items {
            let count = item.cnt.max(1);
            if item.data == 1000001 {
                town_hall = town_hall.max(item.lvl);
            }
            if item.data == 1000015 || item.data == 1000064 {
                total_builders += count;
            }
            if item.data == 1000071 {
                hero_hall_lvl = hero_hall_lvl.max(item.lvl);
            }
            if item.data == 1000007 {
                lab_lvl = lab_lvl.max(item.lvl);
            }
            if item.data == 1000068 {
                pet_house_lvl = pet_house_lvl.max(item.lvl);
            }
            if item.data == 1000034 {
                builder_hall = builder_hall.max(item.lvl);
            }
            if item.data == 1000078 {
                has_otto = true;
            }
            if item.data == 1000065 {
                has_bob_control = true;
            }
            if item.data == 1000046 {
                star_lab_lvl = star_lab_lvl.max(item.lvl);
            }
            if item.data == 1000039 {
                clock_tower_lvl = clock_tower_lvl.max(item.lvl);
            }

            let entry = grouped.entry(item.data).or_insert_with(|| (Vec::new(), 0));
            for _ in 0..count {
                entry.0.push(item.lvl);
                if let Some(rem) = item.timer {
                    if rem > 0 {
                        entry.1 += 1;
                    }
                }
                instances.push(InstanceState {
                    id: item.data,
                    lvl: item.lvl,
                    busy_until: item.timer.filter(|&t| t > 0),
                    reserved_for_merge: false,
                });
            }

            if let Some(rem) = item.timer {
                if rem > 0 {
                    let def = game.entities.get(&item.data.to_string());
                    let queue = def
                        .map(|d| d.queue.clone())
                        .unwrap_or_else(|| default_queue.to_string());
                    if queue == "builder" {
                        busy_builders += count;
                    } else if queue == "bb_builder" {
                        bb_busy_builders += count;
                    }
                    active_upgrades.push(ActiveUpgradeInfo {
                        id: item.data,
                        name: def
                            .map(|d| d.name.clone())
                            .unwrap_or_else(|| format!("ID {}", item.data)),
                        queue,
                        from_lvl: item.lvl,
                        to_lvl: item.lvl + 1,
                        remaining_sec: rem,
                        helper_assigned: item.helper_timer.is_some(),
                        helper_recurrent: item.helper_recurrent,
                    });
                }
            }
        }
    }

    let total_builders = total_builders.max(1);
    let busy_builders = busy_builders.min(total_builders);
    let idle_builders = total_builders.saturating_sub(busy_builders);
    let bb_total_builders = if builder_hall == 0 {
        0
    } else {
        let mut count = 1; // Master Builder
        if has_otto || builder_hall >= 6 {
            count += 1;
        }
        if has_bob_control {
            count += 1;
        }
        count.max(bb_busy_builders)
    };
    let bb_busy_builders = bb_busy_builders.min(bb_total_builders);

    let mut catalog_items = Vec::new();
    for (id, (mut lvls, upgrading_count)) in grouped {
        if let Some(def) = game.entities.get(&id.to_string()) {
            lvls.sort_by(|a, b| b.cmp(a));
            catalog_items.push(CatalogItemStatus {
                id,
                name: def.name.clone(),
                village: def.village.clone(),
                category: def.category.clone(),
                queue: def.queue.clone(),
                levels: lvls,
                upgrading_count,
                max_lvl: def.max_lvl_th18,
            });
        }
    }

    let summary = VillageSummary {
        tag: raw.tag.clone().unwrap_or_else(|| "#UNKNOWN".to_string()),
        town_hall,
        total_builders,
        busy_builders,
        idle_builders,
        hero_hall_lvl,
        lab_lvl,
        pet_house_lvl,
        builder_hall,
        bb_total_builders,
        bb_busy_builders,
        star_lab_lvl,
        clock_tower_lvl,
        active_upgrades,
        helpers: Vec::new(),
        catalog_items,
    };

    (instances, summary)
}

fn run_simulation(
    initial_instances: &[InstanceState],
    initial_helpers: &[HelperSimState],
    game: &GameData,
    prefs: &UserPreferences,
    rush_mode: bool,
) -> SimOutcome {
    let mut instances = initial_instances.to_vec();
    let mut helpers = initial_helpers.to_vec();
    let horizon_sec = (prefs.horizon_days as u64) * 86400;

    let th_lvl = instances
        .iter()
        .find(|i| i.id == 1000001)
        .map(|i| i.lvl)
        .unwrap_or(18);
    let th_req = game.th_requirements.get(&th_lvl.to_string());

    let include_home = prefs.village_scope != "builder";
    let include_bb = prefs.village_scope != "home";

    // Count builders from 1000015 + 1000064
    let num_builders = instances
        .iter()
        .filter(|i| i.id == 1000015 || i.id == 1000064)
        .count()
        .max(1);

    let bh_lvl = instances
        .iter()
        .find(|i| i.id == 1000034)
        .map(|i| i.lvl)
        .unwrap_or(0);
    let has_otto = instances.iter().any(|i| i.id == 1000078);
    let has_bob_control = instances.iter().any(|i| i.id == 1000065);
    let bb_active_count = instances
        .iter()
        .filter(|i| {
            i.busy_until.is_some()
                && game
                    .entities
                    .get(&i.id.to_string())
                    .map(|d| d.queue == "bb_builder")
                    .unwrap_or(false)
        })
        .count();
    let num_bb_builders = if bh_lvl == 0 {
        0
    } else {
        let mut count = 1usize;
        if has_otto || bh_lvl >= 6 {
            count += 1;
        }
        if has_bob_control {
            count += 1;
        }
        count.max(bb_active_count)
    };

    #[derive(Debug, Clone)]
    struct LaneSlot {
        label: String,
        kind: String, // "builder", "lab", "pet", "bb_builder", "bb_lab"
        free_at: u64,
        task_idx: Option<usize>,
        inst_idx: Option<usize>,
    }

    let mut lanes = Vec::new();
    if include_home {
        for b in 0..num_builders {
            lanes.push(LaneSlot {
                label: format!("Builder {}", b + 1),
                kind: "builder".to_string(),
                free_at: 0,
                task_idx: None,
                inst_idx: None,
            });
        }
        lanes.push(LaneSlot {
            label: "Laboratory".to_string(),
            kind: "lab".to_string(),
            free_at: 0,
            task_idx: None,
            inst_idx: None,
        });
        lanes.push(LaneSlot {
            label: "Pet House".to_string(),
            kind: "pet".to_string(),
            free_at: 0,
            task_idx: None,
            inst_idx: None,
        });
    }
    if include_bb && num_bb_builders > 0 {
        for b in 0..num_bb_builders {
            lanes.push(LaneSlot {
                label: format!("BB Builder {}", b + 1),
                kind: "bb_builder".to_string(),
                free_at: 0,
                task_idx: None,
                inst_idx: None,
            });
        }
        lanes.push(LaneSlot {
            label: "Star Lab".to_string(),
            kind: "bb_lab".to_string(),
            free_at: 0,
            task_idx: None,
            inst_idx: None,
        });
    }

    let mut tasks: Vec<ScheduledTask> = Vec::new();

    // Seed already-running upgrades at t=0 (longest remaining first, never overlapping on one lane)
    let mut active_indices: Vec<(usize, u64)> = instances
        .iter()
        .enumerate()
        .filter_map(|(idx, inst)| inst.busy_until.map(|rem| (idx, rem)))
        .collect();
    active_indices.sort_by(|a, b| b.1.cmp(&a.1));

    for (i_idx, rem) in active_indices {
        let inst = &instances[i_idx];
        let def = game.entities.get(&inst.id.to_string());
        let kind = def.map(|d| d.queue.as_str()).unwrap_or("builder");
        let village = def
            .map(|d| d.village.clone())
            .unwrap_or_else(|| "home".to_string());
        if (village == "home" && !include_home) || (village == "builder" && !include_bb) {
            continue;
        }
        let name = def
            .map(|d| d.name.clone())
            .unwrap_or_else(|| format!("ID {}", inst.id));
        let category = def
            .map(|d| d.category.clone())
            .unwrap_or_else(|| "other_building".to_string());
        let resource = def
            .map(|d| d.resource.clone())
            .unwrap_or_else(|| "gold".to_string());

        let Some(slot_pos) = lanes
            .iter()
            .position(|l| l.kind == kind && l.task_idx.is_none())
        else {
            continue;
        };

        let t_idx = tasks.len();
        tasks.push(ScheduledTask {
            step_index: t_idx + 1,
            lane: lanes[slot_pos].label.clone(),
            entity_id: inst.id,
            name,
            village,
            category,
            from_lvl: inst.lvl,
            to_lvl: inst.lvl + 1,
            start_sec: 0,
            end_sec: rem,
            cost: 0,
            resource,
            reason: "Active".to_string(),
            is_merge: false,
            helper_boost_sec: 0,
            finishes_during_sleep: is_in_sleep_window(rem, prefs),
        });
        lanes[slot_pos].free_at = rem;
        lanes[slot_pos].task_idx = Some(t_idx);
        lanes[slot_pos].inst_idx = Some(i_idx);
    }

    // Reserve top-N source buildings for required TH merges
    let mut required_merges_remaining: Vec<MergeRecipe> = Vec::new();
    if let Some(req) = th_req {
        for rm in &req.required_merges {
            if let Some(recipe) = game.merges.iter().find(|m| m.id == rm.merge_id) {
                let existing = instances
                    .iter()
                    .filter(|i| i.id == recipe.result_id)
                    .count() as u32;
                let needed = rm.count.saturating_sub(existing);
                for _ in 0..needed {
                    required_merges_remaining.push(recipe.clone());
                }
            }
        }
    }

    // Mark the highest-level instances of consumed buildings as reserved for merge
    for recipe in &required_merges_remaining {
        for cons in &recipe.consumes {
            let mut matching: Vec<usize> = instances
                .iter()
                .enumerate()
                .filter(|(_, i)| i.id == cons.id && !i.reserved_for_merge)
                .map(|(idx, _)| idx)
                .collect();
            matching.sort_by(|&a, &b| {
                let la = instances[a].lvl + if instances[a].busy_until.is_some() { 1 } else { 0 };
                let lb = instances[b].lvl + if instances[b].busy_until.is_some() { 1 } else { 0 };
                lb.cmp(&la)
            });
            for idx in matching.into_iter().take(cons.count as usize) {
                instances[idx].reserved_for_merge = true;
            }
        }
    }

    let mut th_ready_sec: Option<u64> = None;
    let mut now: u64 = 0;
    let mut safety_iters = 0usize;

    let clock_tower_lvl = instances
        .iter()
        .find(|i| i.id == 1000039)
        .map(|i| i.lvl)
        .unwrap_or(0);
    let clock_tower_boost_sec: u64 = if include_bb && num_bb_builders > 0 && clock_tower_lvl > 0 {
        (14 + (clock_tower_lvl.saturating_sub(1)) * 2) as u64 * 60
    } else {
        0
    };
    let clock_tower_save_sec: u64 = clock_tower_boost_sec * 9;
    let mut clock_tower_ready_at: u64 = 0;

    let mut recommended_builder_helper_target: Option<String> = None;
    let mut recommended_lab_helper_target: Option<String> = None;

    while now < horizon_sec && safety_iters < 500 {
        safety_iters += 1;

        // 1. Complete any finished tasks at `now`
        for lane in lanes.iter_mut() {
            if lane.free_at <= now {
                if let Some(t_idx) = lane.task_idx.take() {
                    let task = &tasks[t_idx];
                    if task.is_merge {
                        if let Some(recipe) = game.merges.iter().find(|m| m.result_id == task.entity_id) {
                            // Consume required buildings (mark id=0 so existing indices stay valid)
                            for cons in &recipe.consumes {
                                let mut removed = 0u32;
                                for inst in instances.iter_mut() {
                                    if removed < cons.count
                                        && inst.id == cons.id
                                        && inst.lvl >= cons.lvl
                                        && inst.busy_until == Some(now)
                                    {
                                        inst.id = 0;
                                        inst.busy_until = None;
                                        removed += 1;
                                    }
                                }
                            }
                            instances.push(InstanceState {
                                id: recipe.result_id,
                                lvl: 1,
                                busy_until: None,
                                reserved_for_merge: false,
                            });
                        }
                    } else if let Some(i_idx) = lane.inst_idx.take() {
                        if let Some(inst) = instances.get_mut(i_idx) {
                            inst.lvl = task.to_lvl;
                            inst.busy_until = None;
                        }
                    }
                }
            }
        }

        // 2. Apply Helper Hut boosts if ready at `now`
        for h in helpers.iter_mut() {
            if h.next_ready_sec <= now && h.boost_per_cycle_sec() > 0 {
                let target_lane_idx = if h.role == "builder" {
                    lanes
                        .iter()
                        .enumerate()
                        .filter(|(_, l)| l.kind == "builder" && l.free_at > now && l.task_idx.is_some())
                        .max_by_key(|(_, l)| {
                            let is_prereq = l
                                .task_idx
                                .map(|ti| tasks[ti].reason.contains("Prerequisite") || tasks[ti].is_merge)
                                .unwrap_or(false);
                            (is_prereq as u8, l.free_at)
                        })
                        .map(|(idx, _)| idx)
                } else if h.role == "lab" {
                    lanes
                        .iter()
                        .enumerate()
                        .find(|(_, l)| l.kind == "lab" && l.free_at > now && l.task_idx.is_some())
                        .map(|(idx, _)| idx)
                } else {
                    None
                };

                if let Some(l_idx) = target_lane_idx {
                    if let Some(t_idx) = lanes[l_idx].task_idx {
                        let save = h.boost_per_cycle_sec().min(lanes[l_idx].free_at - now);
                        lanes[l_idx].free_at -= save;
                        tasks[t_idx].end_sec = lanes[l_idx].free_at;
                        tasks[t_idx].helper_boost_sec += save;
                        tasks[t_idx].finishes_during_sleep = is_in_sleep_window(lanes[l_idx].free_at, prefs);

                        if let Some(i_idx) = lanes[l_idx].inst_idx {
                            if let Some(inst) = instances.get_mut(i_idx) {
                                inst.busy_until = Some(lanes[l_idx].free_at);
                            }
                        }

                        if h.role == "builder" && recommended_builder_helper_target.is_none() {
                            recommended_builder_helper_target = Some(format!(
                                "{} ({} → {})",
                                tasks[t_idx].name, tasks[t_idx].from_lvl, tasks[t_idx].to_lvl
                            ));
                        }
                        if h.role == "lab" && recommended_lab_helper_target.is_none() {
                            recommended_lab_helper_target = Some(format!(
                                "{} ({} → {})",
                                tasks[t_idx].name, tasks[t_idx].from_lvl, tasks[t_idx].to_lvl
                            ));
                        }

                        h.next_ready_sec = now + h.cycle_period_sec();
                    }
                }
            }
        }

        // 3. Assign work to free lanes (only when awake if sleep mode is enabled, except at t=0)
        let awake_now = now == 0 || !is_in_sleep_window(now, prefs);
        for lane in lanes.iter_mut() {
            if lane.free_at > now {
                continue;
            }
            if !awake_now {
                lane.free_at = next_awake_sec(now, prefs);
                continue;
            }

            if lane.kind == "builder" {
                // Check if TH upgrade itself can start!
                if th_ready_sec.is_none() {
                    if let Some(req) = th_req {
                        let prereqs_met = req.required_merges.iter().all(|rm| {
                            if let Some(recipe) = game.merges.iter().find(|m| m.id == rm.merge_id) {
                                let built = instances
                                    .iter()
                                    .filter(|i| i.id == recipe.result_id && i.busy_until.is_none())
                                    .count() as u32;
                                built >= rm.count
                            } else {
                                true
                            }
                        });
                        if prereqs_met {
                            if let Some(th_inst) =
                                instances.iter_mut().find(|i| i.id == 1000001 && i.busy_until.is_none())
                            {
                                let factor = 100u64.saturating_sub(prefs.gold_pass_discount.min(20) as u64);
                                let cost = (req.th_upgrade_cost * factor) / 100;
                                let dur = (req.th_upgrade_time_sec * factor) / 100;
                                let end = now + dur;
                                th_inst.busy_until = Some(end);
                                th_ready_sec = Some(now);
                                let t_idx = tasks.len();
                                tasks.push(ScheduledTask {
                                    step_index: t_idx + 1,
                                    lane: lane.label.clone(),
                                    entity_id: 1000001,
                                    name: "Town Hall".to_string(),
                                    village: "home".to_string(),
                                    category: "town_hall".to_string(),
                                    from_lvl: th_inst.lvl,
                                    to_lvl: req.next_th,
                                    start_sec: now,
                                    end_sec: end,
                                    cost,
                                    resource: req.th_upgrade_resource.clone(),
                                    reason: "Town Hall Target".to_string(),
                                    is_merge: false,
                                    helper_boost_sec: 0,
                                    finishes_during_sleep: is_in_sleep_window(end, prefs),
                                });
                                lane.free_at = end;
                                lane.task_idx = Some(t_idx);
                                continue;
                            }
                        }
                    }
                }

                // Check if any merge recipe is ready to execute right now
                let mut started_merge = false;
                for recipe in &required_merges_remaining {
                    let already_built_or_building = instances
                        .iter()
                        .filter(|i| i.id == recipe.result_id)
                        .count();
                    let needed_total = th_req
                        .and_then(|r| r.required_merges.iter().find(|rm| rm.merge_id == recipe.id))
                        .map(|rm| rm.count as usize)
                        .unwrap_or(0);
                    if already_built_or_building >= needed_total {
                        continue;
                    }
                    let can_merge = recipe.consumes.iter().all(|c| {
                        instances
                            .iter()
                            .filter(|i| i.id == c.id && i.lvl >= c.lvl && i.busy_until.is_none())
                            .count()
                            >= c.count as usize
                    });
                    if can_merge {
                        let factor = 100u64.saturating_sub(prefs.gold_pass_discount.min(20) as u64);
                        let cost = (recipe.cost * factor) / 100;
                        let dur = (recipe.time_sec * factor) / 100;
                        let end = now + dur;
                        // Mark consumed instances as busy until merge ends
                        for c in &recipe.consumes {
                            let mut marked = 0u32;
                            for inst in instances.iter_mut() {
                                if marked < c.count
                                    && inst.id == c.id
                                    && inst.lvl >= c.lvl
                                    && inst.busy_until.is_none()
                                {
                                    inst.busy_until = Some(end);
                                    marked += 1;
                                }
                            }
                        }
                        let t_idx = tasks.len();
                        tasks.push(ScheduledTask {
                            step_index: t_idx + 1,
                            lane: lane.label.clone(),
                            entity_id: recipe.result_id,
                            name: recipe.result_name.clone(),
                            village: "home".to_string(),
                            category: "defense".to_string(),
                            from_lvl: 0,
                            to_lvl: 1,
                            start_sec: now,
                            end_sec: end,
                            cost,
                            resource: recipe.resource.clone(),
                            reason: "TH Prerequisite Merge".to_string(),
                            is_merge: true,
                            helper_boost_sec: 0,
                            finishes_during_sleep: is_in_sleep_window(end, prefs),
                        });
                        lane.free_at = end;
                        lane.task_idx = Some(t_idx);
                        started_merge = true;
                        break;
                    }
                }
                if started_merge {
                    continue;
                }

                // Pick best builder upgrade candidate
                let candidate = pick_best_candidate(&instances, game, prefs, "builder", rush_mode, now);
                if let Some((inst_idx, reason)) = candidate {
                    let ent_id = instances[inst_idx].id;
                    let from_lvl = instances[inst_idx].lvl;
                    let to_lvl = from_lvl + 1;
                    if let Some(def) = game.entities.get(&ent_id.to_string()) {
                        let (cost, dur) = def.stats_for_level(to_lvl, prefs.gold_pass_discount);
                        let end = now + dur;
                        instances[inst_idx].busy_until = Some(end);
                        let t_idx = tasks.len();
                        tasks.push(ScheduledTask {
                            step_index: t_idx + 1,
                            lane: lane.label.clone(),
                            entity_id: ent_id,
                            name: def.name.clone(),
                            village: def.village.clone(),
                            category: def.category.clone(),
                            from_lvl,
                            to_lvl,
                            start_sec: now,
                            end_sec: end,
                            cost,
                            resource: def.resource.clone(),
                            reason,
                            is_merge: false,
                            helper_boost_sec: 0,
                            finishes_during_sleep: is_in_sleep_window(end, prefs),
                        });
                        lane.free_at = end;
                        lane.task_idx = Some(t_idx);
                        lane.inst_idx = Some(inst_idx);
                    }
                }
            } else {
                // Lab or Pet House
                let candidate = pick_best_candidate(&instances, game, prefs, &lane.kind, rush_mode, now);
                if let Some((inst_idx, reason)) = candidate {
                    let ent_id = instances[inst_idx].id;
                    let from_lvl = instances[inst_idx].lvl;
                    let to_lvl = from_lvl + 1;
                    if let Some(def) = game.entities.get(&ent_id.to_string()) {
                        let (cost, dur) = def.stats_for_level(to_lvl, prefs.gold_pass_discount);
                        let end = now + dur;
                        instances[inst_idx].busy_until = Some(end);
                        let t_idx = tasks.len();
                        tasks.push(ScheduledTask {
                            step_index: t_idx + 1,
                            lane: lane.label.clone(),
                            entity_id: ent_id,
                            name: def.name.clone(),
                            village: def.village.clone(),
                            category: def.category.clone(),
                            from_lvl,
                            to_lvl,
                            start_sec: now,
                            end_sec: end,
                            cost,
                            resource: def.resource.clone(),
                            reason,
                            is_merge: false,
                            helper_boost_sec: 0,
                            finishes_during_sleep: is_in_sleep_window(end, prefs),
                        });
                        lane.free_at = end;
                        lane.task_idx = Some(t_idx);
                        lane.inst_idx = Some(inst_idx);
                    }
                }
            }
        }

        // 3b. Trigger Clock Tower (10x BB boost) when awake, off cooldown, and all BB lanes are busy
        if clock_tower_boost_sec > 0 && clock_tower_ready_at <= now && awake_now {
            let bb_lanes_count = lanes
                .iter()
                .filter(|l| l.kind == "bb_builder" || l.kind == "bb_lab")
                .count();
            let bb_busy_count = lanes
                .iter()
                .filter(|l| {
                    (l.kind == "bb_builder" || l.kind == "bb_lab")
                        && l.free_at > now + clock_tower_boost_sec
                        && l.task_idx.is_some()
                })
                .count();

            if bb_lanes_count > 0 && bb_busy_count == bb_lanes_count {
                for l in lanes.iter_mut() {
                    if (l.kind == "bb_builder" || l.kind == "bb_lab") && l.free_at > now {
                        if let Some(t_idx) = l.task_idx {
                            let save = clock_tower_save_sec.min(l.free_at - now);
                            l.free_at -= save;
                            tasks[t_idx].end_sec = l.free_at;
                            tasks[t_idx].helper_boost_sec += save;
                            tasks[t_idx].finishes_during_sleep =
                                is_in_sleep_window(l.free_at, prefs);
                            if let Some(i_idx) = l.inst_idx {
                                if let Some(inst) = instances.get_mut(i_idx) {
                                    inst.busy_until = Some(l.free_at);
                                }
                            }
                        }
                    }
                }
                let ct_idx = tasks.len();
                tasks.push(ScheduledTask {
                    step_index: ct_idx + 1,
                    lane: "Clock Tower".to_string(),
                    entity_id: 1000039,
                    name: format!("Clock Tower Boost (Lv {})", clock_tower_lvl),
                    village: "builder".to_string(),
                    category: "clock_tower".to_string(),
                    from_lvl: clock_tower_lvl,
                    to_lvl: clock_tower_lvl,
                    start_sec: now,
                    end_sec: now + clock_tower_boost_sec,
                    cost: 0,
                    resource: "elixir".to_string(),
                    reason: "Clock Tower (10x BB Boost)".to_string(),
                    is_merge: false,
                    helper_boost_sec: clock_tower_save_sec,
                    finishes_during_sleep: false,
                });
                clock_tower_ready_at = now + 79200; // 22h cooldown
            }
        }

        // Advance `now` to the earliest busy lane or helper cooldown
        let next_lane_event = lanes
            .iter()
            .filter(|l| l.free_at > now)
            .map(|l| l.free_at)
            .min();
        let next_helper_event = helpers
            .iter()
            .filter(|h| h.next_ready_sec > now && h.boost_per_cycle_sec() > 0)
            .map(|h| h.next_ready_sec)
            .min();
        let next_ct_event = if clock_tower_boost_sec > 0 && clock_tower_ready_at > now {
            Some(clock_tower_ready_at)
        } else {
            None
        };

        let next_helper_or_ct = match (next_helper_event, next_ct_event) {
            (Some(a), Some(b)) => Some(a.min(b)),
            (Some(a), None) => Some(a),
            (None, Some(b)) => Some(b),
            (None, None) => None,
        };

        let next_t = match (next_lane_event, next_helper_or_ct) {
            (Some(a), Some(b)) => a.min(b),
            (Some(a), None) => a,
            _ => break,
        };
        if next_t <= now {
            break;
        }
        now = next_t;
    }

    let mut th_blockers = Vec::new();
    let wiz_need_17 = instances
        .iter()
        .filter(|i| i.id == 1000011 && i.reserved_for_merge && i.lvl < 17)
        .count();
    if wiz_need_17 > 0 {
        th_blockers.push(format!("{}× Wizard Tower below Lv 17", wiz_need_17));
    }
    let swt_count = instances.iter().filter(|i| i.id == 1000095).count();
    if swt_count < 2 {
        th_blockers.push(format!("{}× Super Wizard Tower merge remaining", 2 - swt_count));
    }

    SimOutcome {
        tasks,
        th_ready_sec,
        th_blockers,
        recommended_builder_helper_target,
        recommended_lab_helper_target,
    }
}

fn is_in_sleep_window(sim_sec: u64, prefs: &UserPreferences) -> bool {
    if !prefs.sleep_enabled {
        return false;
    }
    let local_sec = (prefs.now_unix_sec as i64)
        + (sim_sec as i64)
        + (prefs.local_offset_min as i64) * 60;
    let sec_of_day = local_sec.rem_euclid(86400) as u32;
    let min_of_day = sec_of_day / 60;
    let start = prefs.sleep_start_min % 1440;
    let end = prefs.sleep_end_min % 1440;
    if start < end {
        min_of_day >= start && min_of_day < end
    } else if start > end {
        min_of_day >= start || min_of_day < end
    } else {
        false
    }
}

fn next_awake_sec(sim_sec: u64, prefs: &UserPreferences) -> u64 {
    if !is_in_sleep_window(sim_sec, prefs) {
        return sim_sec;
    }
    let local_sec = (prefs.now_unix_sec as i64)
        + (sim_sec as i64)
        + (prefs.local_offset_min as i64) * 60;
    let sec_of_day = local_sec.rem_euclid(86400) as u64;
    let end_sec = ((prefs.sleep_end_min % 1440) as u64) * 60;
    let delta = if end_sec > sec_of_day {
        end_sec - sec_of_day
    } else {
        86400 - sec_of_day + end_sec
    };
    sim_sec + delta
}

fn pick_best_candidate(
    instances: &[InstanceState],
    game: &GameData,
    prefs: &UserPreferences,
    queue: &str,
    rush_mode: bool,
    now: u64,
) -> Option<(usize, String)> {
    let mut best: Option<(i32, u32, usize, String)> = None;

    for (idx, inst) in instances.iter().enumerate() {
        if inst.busy_until.is_some() || inst.id == 1000001 {
            continue;
        }
        let Some(def) = game.entities.get(&inst.id.to_string()) else {
            continue;
        };
        if def.queue != queue || inst.lvl >= def.max_lvl_th18 {
            continue;
        }
        if prefs.cwl_hero_freeze && def.category == "hero" {
            continue;
        }

        let tier = prefs
            .focus
            .get(&inst.id.to_string())
            .copied()
            .unwrap_or(PriorityTier::Normal);
        if tier == PriorityTier::Skip && !inst.reserved_for_merge {
            continue;
        }

        let (base_score, reason) = if inst.reserved_for_merge && inst.lvl < 17 {
            (1000, "TH Prerequisite (Merge)".to_string())
        } else if tier == PriorityTier::MustMax {
            if rush_mode {
                (500, "Focus (Must Max - Post Prereq)".to_string())
            } else {
                (950, "Focus (Must Max)".to_string())
            }
        } else if def.name == "Army Camp" || def.name == "Clan Castle" {
            (800, "Core Offense".to_string())
        } else if def.name == "Gold Storage" || def.name == "Elixir Storage" {
            (750, "Storage Capacity".to_string())
        } else {
            (300, "Focus (Normal)".to_string())
        };

        let (_, dur) = def.stats_for_level(inst.lvl + 1, prefs.gold_pass_discount);
        let sleep_penalty = if is_in_sleep_window(now + dur, prefs) {
            -400
        } else {
            0
        };
        let score = base_score + sleep_penalty;

        let key = (score, inst.lvl);
        let replace = match &best {
            None => true,
            Some((b_score, b_lvl, _, _)) => key > (*b_score, *b_lvl),
        };
        if replace {
            best = Some((score, inst.lvl, idx, reason));
        }
    }

    best.map(|(_, _, idx, reason)| (idx, reason))
}

# ClashOptimizer

**Strategic Clash of Clans Upgrade Optimizer** powered by **Rust (WebAssembly)**, **Bun**, **SolidJS**, and **Tailwind CSS**.

Live site: **[https://clashoptimizer.oivas000.tech](https://clashoptimizer.oivas000.tech)**

---

## Features

- **Home Village, Builder Base & Dual-Village Modes**
  - Switch seamlessly between **Both Villages**, **Home Village Only**, or **Builder Base Only**.
  - Scope-aware overview cards showing only the relevant Town Hall / Builder Hall stats, active builders, Lab / Star Lab / Pet House progress, and Helper Hut cooldowns.
- **Custom Focus & Priority Rules**
  - Assign **Focus**, **Normal**, or **Skip** per item across **Troops & Spells**, **Heroes**, **Pets**, **Defenses**, and **Other Buildings** (with separate selection for Home Village and Builder Base).
  - Supports **Gold Pass** discounts (`0%`–`20%`), **CWL Hero Freeze**, and **Export / Import Rules** (`.json` with account `#TAG` and timestamp).
  - All preferences and checklists are persisted in browser `localStorage`.
- **Conditional Town Hall Rush Mode**
  - Resolves Town Hall prerequisites and permanent building merges (such as `2× Lv 17 Wizard Tower → Super Wizard Tower`) using the highest-level existing buildings.
  - Only surfaces **TH Rush Mode** when deferring non-prerequisite `Focus` items actually moves your Town Hall upgrade start date earlier.
- **Helper Hut & Clock Tower Simulation**
  - Models **Builder's Apprentice**, **Lab Assistant**, and **Alchemist** cooldown cycles and recommends the next critical-path target.
  - Schedules **Builder Base Clock Tower** (`10×` boost) only when awake, off cooldown, and all BB Builders + Star Lab are busy.
- **Sleep-Aware Optimization**
  - Configure your local **Sleep Window** (`Start → End`) so the scheduler avoids finishing upgrades overnight and highlights unavoidable sleep finishes.
- **Interactive Gantt, Step List & Ordered To-Do List**
  - **Gantt Timeline:** Zoom from **1 day** (`2h` ticks) up to **1 month** (`1m` compact view), with sticky queue headers, category colors, `NOW` active indicators, and sleep-band shading.
  - **Ordered To-Do List:** Chronologically sorted by build start time with local dates/times, remaining resource totals, check-off tracking, and **Export `.md` / `.csv`**.
- **System / Light / Dark Theme**
  - Defaults to your OS preference with a single-click header toggle.

---

## Tech Stack

- **Optimization Engine:** Rust + `wasm-bindgen` + `serde` (`rust-engine/`)
- **Frontend:** Bun + Vite + SolidJS + Tailwind CSS v4 + `lucide-solid` (`web/`)
- **Deployment:** GitHub Actions → GitHub Pages (`clashoptimizer.oivas000.tech`)

---

## Local Development

### Prerequisites
- [Rust](https://rustup.rs/) with `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`)
- [`wasm-pack`](https://rustwasm.github.io/wasm-pack/installer/)
- [Bun](https://bun.sh/)

### Run Locally

```bash
# 1. Build the Rust WASM package
cd rust-engine
cargo test
wasm-pack build --target web --out-dir ../web/src/wasm

# 2. Start the SolidJS dev server
cd ../web
bun install
bun run dev
```

Open `http://localhost:5173` in your browser and paste your in-game Clash of Clans village export JSON via **Import Village JSON**.

---

## Publishing to GitHub & GitHub Pages

1. **Make `deploy.sh` executable and push:**
   ```bash
   chmod +x deploy.sh
   ./deploy.sh "Initial release"
   ```
2. **Enable GitHub Pages in Repository Settings:**
   - Go to **GitHub → Settings → Pages → Source** and select **GitHub Actions**.
   - Set **Custom domain** to `clashoptimizer.oivas000.tech` (also included via `web/public/CNAME`) and enable **Enforce HTTPS**.
3. **Configure DNS:**
   - Add a `CNAME` record for `clashoptimizer` pointing to `oivas000.github.io`.

---

© 2027 SAVIO PRINCE

# 🔥 FIREWATCH UB

**Улаанбаатарын галын эрсдэлийн нээлттэй тагнуулын систем** — гал гарахаас *өмнө* 204 хорооны эрсдэлийг бодит нээлттэй өгөгдөл, ил тод загвар, 3D сургалтын симуляцаар харуулна.
**An open fire-risk intelligence system for Ulaanbaatar** — shows the risk of all 204 khoroos *before* a fire starts, using real open data, a transparent model and a 3D training simulation.

> ⚠️ **Гал гарвал 101, бусад яаралтай тусламж 105.** Энэ апп дуудлага хүлээж авахгүй.
> **In a fire call 101, other emergencies 105.** This app does not take emergency reports.

| Нүүр · Start | Хорооны тайлбар · Khoroo panel |
|---|---|
| ![Start page](docs/screenshots/home-light.png) | ![Khoroo panel](docs/screenshots/map-panel-light.png) |
| **3D тактик симуляц · 3D tactical simulation** | **Шударга ML · Honest ML** |
| ![3D tactical](docs/screenshots/tactical-3d.png) | ![ML lab](docs/screenshots/ml-lab.png) |

---

## Монголоор

### Энэ юу вэ?
FIREWATCH UB нь иргэн, гал команд, цагдаагийн байгууллагад зориулсан вэб апп. Гол нь **газрын зураг**:

- **Бодит хил, бодит барилга.** 9 дүүргийн хил, 12 гал унтраах анги, 116 эмнэлэг, **35 175 гэр ба 320 444 барилга** OpenStreetMap-аас татагдсан. Цэг бүр барилгатай ~450 м нүд — өнгө нь эрсдэл, хэмжээ нь нягтрал.
- **"Миний хороо хэр эрсдэлтэй вэ?" — 3 товшилтоор.** Байршил эсвэл хайлт → оноо, **яагаад** (тоогоор задалсан), ойрын анги ба ирэх хугацаа, цаг агаар, юу хийх зөвлөмж, хуваалцах карт.
- **Ирэх 48 цаг.** Open-Meteo-гийн бодит цагийн урьдчилсан мэдээгээр эрсдэл цаг тутам хэрхэн өөрчлөгдөхийг тоглуулна.
- **3D тактик симуляц.** Газрын гадарга, бодит OSM барилгууд дээр бодит салхиар галын тархалт, утааны чиглэл, ангиас ирэх зам (OSRM). Үргэлж **СИМУЛЯЦ** гэж тэмдэглэгдэнэ.
- **Шударга ML.** Бодит дуудлагын өгөгдөлгүй үед магадлал **түгжээтэй**. ML лаборатори зөвхөн ДЕМО өгөгдөл дээр Web Worker-т сурч, cross-validation, калибровкоо ил харуулна.
- **Танилцуулгын горим.** Толгой хэсгийн **▶ Танилцуулга** товч (эсвэл `/?tour=1`) — ангид үзүүлэх 2 минутын автомат аялал.
- **Офлайн PWA.** Сүүлд үзсэн газрын зураг, сүүлийн цаг агаар (ХУУЧИН гэж шошголж) офлайн ажиллана.

### Ажиллуулах
```bash
npm install
npm run dev          # http://localhost:3000
```
Шаардлага: Node.js ≥ 22.5. Түлхүүргүйгээр бүрэн ажиллана; `.env.example`-ийг `.env` болгон хуулж `GEMINI_API_KEY` (AI тайлбар), `FIRMS_MAP_KEY` (NASA хиймэл дагуулын галын цэг), `ADMIN_TOKEN` (өгөгдөл импорт)-ийг нэмж болно.

### Вэб сайт болгох (Render)
`render.yaml` бэлэн: GitHub руу push хийгээд Render → **New → Blueprint** → репо сонгоход л болно. Алхам алхмаар: [docs/DEPLOY.md](docs/DEPLOY.md).

### Тоо бүр шошготой
**БОДИТ** — нээлттэй эх сурвалжаас · **ЗАГВАР** — томьёогоор тооцсон · **ЖИШЭЭ** — түр орлуулга · **СИМУЛЯЦ** — сургалт · **ӨГӨГДӨЛГҮЙ** — нээлттэй өгөгдөл алга (жишээ нь гидрант: OSM-д 0). Дэлгэрэнгүй: [docs/DATA.md](docs/DATA.md).

---

## In English

### Architecture
```mermaid
flowchart LR
  subgraph Sources["Real open data"]
    OSM["OpenStreetMap\nborders · stations · 320k buildings"]
    OM["Open-Meteo\n9 points · 48 h hourly"]
    TILES["OpenFreeMap tiles\nTerrarium DEM"]
    FIRMS["NASA FIRMS\n(optional key)"]
    NEMA["NEMA CSV import\n(when real)"]
  end
  subgraph Build["Build time"]
    GEO["scripts/build-geodata.mjs"]
    ANCH["scripts/build-khoroo-anchors.ts\n(weighted k-means)"]
  end
  subgraph Server["Express + SQLite"]
    WX["/api/weather (cache, retry)"]
    FI["/api/firms"]
    ML["/api/ml/* (gated training)"]
    AI["/api/ai/explain (Gemini, grounded)"]
  end
  subgraph Client["React 19 + MapLibre GL 6"]
    RISK["riskEngine · riskTimeline"]
    MAP["Map: dots · cells · heat · wind · 3D"]
    SIM["3D fire-spread simulation"]
    LAB["ML lab (Web Worker, DEMO)"]
    SW["Service worker (offline)"]
  end
  OSM --> GEO --> ANCH --> RISK
  OM --> WX --> RISK
  NEMA --> ML --> RISK
  FIRMS --> FI --> MAP
  TILES --> MAP
  RISK --> MAP --> SIM
  AI --> MAP
```

### Run
```bash
npm install
npm run dev            # dev server with Vite middleware on :3000
npm run lint           # tsc --noEmit
npm test               # 78 unit/integration tests (node:test via tsx)
npx playwright install chromium && npm run test:e2e   # 16 smoke runs (8 tests × desktop + 360 px)
npm run build && npm run start:prod                   # production (cross-platform)
npm run geodata        # refresh the real OSM geodata (see docs/DATA.md)
```

### How the risk works
1. **Exposure (REAL-derived):** OSM building/ger counts per khoroo cell, real district borders, real station positions.
2. **Index (MODELLED):** `0.34·ger + 0.20·access + 0.18·hydrant gap + 0.16·response delay + 0.12·population`, anchored to the district index, plus a live fire-weather term. Weights are public and explained per khoroo ("Why this score?").
3. **Time (REAL forecast → MODELLED):** hourly fire-weather index from Open-Meteo; ger-heavy khoroos get up to +5 during stove hours in the heating season.
4. **ML (gated):** logistic regression on khoroo-months with a fit / calibration / test time split, Platt calibration, rolling-origin + leave-one-district-out CV. Probabilities unlock only if AUC ≥ 0.65, Brier < baseline and ECE ≤ 0.12 **on real data**. Today there is no real call data, so they are locked. See [docs/MODEL_CARD.md](docs/MODEL_CARD.md).

### Accessibility
WCAG 2.1 AA targets: colour-blind-safe risk scale with text labels, keyboard-operable map controls and combobox search, a **table view** of every map value, focus rings, `prefers-reduced-motion` respected (no orbit, no particles, no auto camera flights), 360 px layout without horizontal scroll (tested).

### Limitations (honest list)
- Khoroo borders are approximate (OSM has none for UB); khoroo centres are placed by building density.
- District population / ger % are reference values (NSO API not integrated); hydrant data does not exist openly.
- The 3D fire spread is a teaching simulation, not a fire-behaviour model; OSRM ETA is a passenger-car estimate.
- No real incident data yet → no real ML probabilities.

### Docs
[AUDIT_REPORT.md](AUDIT_REPORT.md) · [CHANGELOG.md](CHANGELOG.md) · [ROADMAP.md](ROADMAP.md) · [docs/DATA.md](docs/DATA.md) · [docs/MODEL_CARD.md](docs/MODEL_CARD.md) · [docs/adr/0001-maplibre-gl.md](docs/adr/0001-maplibre-gl.md) · [docs/DEPLOY.md](docs/DEPLOY.md)

Map data © OpenStreetMap contributors (ODbL). Weather © Open-Meteo (CC BY 4.0). Tiles © OpenFreeMap / OpenMapTiles.

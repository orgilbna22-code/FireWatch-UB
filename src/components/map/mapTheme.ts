import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import type { RiskLevel } from '../../types';

/**
 * Accessible risk scale (shared by every map layer and legend).
 * Lightness decreases monotonically from "moderate" to "very high" so the
 * order survives deuteranopia/protanopia; "low" is a distinct blue-teal hue.
 * Colour is never the only cue — every UI also prints the level name.
 */
export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#1BA784',
  moderate: '#F2B10F',
  high: '#F06A1D',
  very_high: '#C3123A',
};

export const RISK_LABEL_MN: Record<RiskLevel, string> = {
  low: 'Бага',
  moderate: 'Дунд',
  high: 'Өндөр',
  very_high: 'Маш өндөр',
};

export const RISK_LABEL_EN: Record<RiskLevel, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  very_high: 'Very high',
};

/**
 * One plain action per level, the way national fire-danger ratings pair each level with what to do
 * (e.g. Australia's AFDRS: "plan and prepare", "be ready to act"). Ours is a MODELLED index, not an
 * official warning, so the actions are prevention only — never evacuation orders.
 */
export const RISK_ACTION_MN: Record<RiskLevel, string> = {
  low: 'Өдөр тутмын галын аюулгүй байдлаа сахь',
  moderate: 'Зуух, яндан, цахилгаанаа шалга',
  high: 'Галтай болгоомжтой бай, бэлэн бай',
  very_high: 'Задгай гал бүү гарга, 101-ийг санаж яв',
};

export const RISK_ACTION_EN: Record<RiskLevel, string> = {
  low: 'Keep up everyday fire safety',
  moderate: 'Check stoves, chimneys and wiring',
  high: 'Be careful with fire and be ready to act',
  very_high: 'No open fires; keep 101 in mind',
};

/** MapLibre `step` expression on a numeric 0–100 `score` property. */
export const riskColorExpression = (prop = 'score') =>
  [
    'step',
    ['get', prop],
    RISK_COLORS.low,
    35,
    RISK_COLORS.moderate,
    55,
    RISK_COLORS.high,
    75,
    RISK_COLORS.very_high,
  ] as unknown as ExpressionSpecification;

export type DataBadge = 'REAL' | 'MODELLED' | 'EST' | 'DEMO' | 'SIM' | 'OFF';

export const BADGE_STYLE: Record<DataBadge, { mn: string; en: string; cls: string }> = {
  REAL: { mn: 'БОДИТ', en: 'REAL', cls: 'fw-badge fw-badge--real' },
  MODELLED: { mn: 'ЗАГВАР', en: 'MODELLED', cls: 'fw-badge fw-badge--model' },
  EST: { mn: 'ТООЦОО', en: 'ESTIMATED', cls: 'fw-badge fw-badge--model' },
  DEMO: { mn: 'ЖИШЭЭ', en: 'DEMO', cls: 'fw-badge fw-badge--demo' },
  SIM: { mn: 'СИМУЛЯЦ', en: 'SIMULATION', cls: 'fw-badge fw-badge--sim' },
  OFF: { mn: 'ӨГӨГДӨЛГҮЙ', en: 'NO DATA', cls: 'fw-badge fw-badge--off' },
};

export type BasemapId = 'tactical' | 'light' | 'streets' | 'satellite';

const OFM = 'https://tiles.openfreemap.org';
/** Overridable at build time, e.g. a self-hosted tile server for an agency deployment. */
const STYLE_BASE = (import.meta.env?.VITE_MAP_STYLE_BASE as string | undefined)?.replace(/\/$/, '') || `${OFM}/styles`;
/** True when tiles come from a self-hosted server whose credits we can't know → use MapLibre's attribution control. */
export const CUSTOM_STYLE_BASE = Boolean(import.meta.env?.VITE_MAP_STYLE_BASE);

export const GLYPHS_URL = `${OFM}/fonts/{fontstack}/{range}.pbf`;
export const LABEL_FONT = ['Noto Sans Regular'];
export const LABEL_FONT_BOLD = ['Noto Sans Bold'];

const satelliteStyle: StyleSpecification = {
  version: 8,
  glyphs: GLYPHS_URL,
  sources: {
    esri: {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
    esriLabels: {
      type: 'raster',
      tiles: [
        'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
    },
    openmaptiles: { type: 'vector', url: `${OFM}/planet` },
  },
  layers: [
    { id: 'esri', type: 'raster', source: 'esri' },
    { id: 'esri-labels', type: 'raster', source: 'esriLabels', paint: { 'raster-opacity': 0.9 } },
  ],
};

export interface BasemapOption {
  id: BasemapId;
  labelMn: string;
  labelEn: string;
  hintMn: string;
  hintEn: string;
  dark: boolean;
  style: string | StyleSpecification;
  swatch: string;
}

export const BASEMAPS: BasemapOption[] = [
  {
    id: 'tactical',
    labelMn: 'Тактик (бараан)',
    labelEn: 'Tactical (dark)',
    hintMn: 'Командын төвийн бараан дэвсгэр — эрсдэл хамгийн тод',
    hintEn: 'Command-centre dark base — risk reads best',
    dark: true,
    style: `${STYLE_BASE}/dark`,
    swatch: 'linear-gradient(135deg,#0b1020,#1b2440 60%,#f06a1d)',
  },
  {
    id: 'light',
    labelMn: 'Цайвар GIS',
    labelEn: 'Light GIS',
    hintMn: 'Хэвлэх, танилцуулахад цэвэрхэн',
    hintEn: 'Clean for print & slides',
    dark: false,
    style: `${STYLE_BASE}/positron`,
    swatch: 'linear-gradient(135deg,#f6f7f9,#dfe4ea)',
  },
  {
    id: 'streets',
    labelMn: 'Гудамж (OSM)',
    labelEn: 'Streets (OSM)',
    hintMn: 'Гудамж, барилга, газрын нэр',
    hintEn: 'Streets, buildings, place names',
    dark: false,
    style: `${STYLE_BASE}/liberty`,
    swatch: 'linear-gradient(135deg,#f3efe6,#cfe3c6 55%,#f6d58e)',
  },
  {
    id: 'satellite',
    labelMn: 'Хиймэл дагуул',
    labelEn: 'Satellite',
    hintMn: 'Esri World Imagery — гэр хорооллыг нүдээр харах',
    hintEn: 'Esri World Imagery — see the ger districts',
    dark: true,
    style: satelliteStyle,
    swatch: 'linear-gradient(135deg,#3b4a37,#5b5244 55%,#1d2633)',
  },
];

/** Keyless global DEM (Mapzen/Tilezen Terrarium on AWS Open Data). */
export const TERRAIN_SOURCE = {
  type: 'raster-dem' as const,
  tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
  tileSize: 256,
  maxzoom: 14,
  encoding: 'terrarium' as const,
  attribution: 'Terrain: Mapzen/Tilezen (AWS Open Data)',
};

export const UB_CENTER_LNGLAT: [number, number] = [106.9177, 47.9184];
/** Map is restricted to the capital region so users can't get lost. */
export const UB_MAX_BOUNDS: [[number, number], [number, number]] = [
  [105.6, 47.05],
  [109.2, 48.6],
];

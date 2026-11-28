import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MLMap } from 'maplibre-gl';
import { EMPTY_FC } from '../core/mapData';
import { HILLSHADE_SOURCE_ID } from '../core/useMapLibre';
import { LABEL_FONT, LABEL_FONT_BOLD, RISK_COLORS, riskColorExpression } from '../mapTheme';

/** User-facing layer groups (each maps to one or more MapLibre layers). */
export type LayerGroup =
  | 'khoroo'
  | 'district'
  | 'heat'
  | 'ger'
  | 'unpaved'
  | 'stations'
  | 'coverage'
  | 'hospitals'
  | 'incidents'
  | 'wind'
  | 'buildings3d'
  | 'hillshade'
  | 'firms';

export const SRC = {
  districts: 'fw-districts',
  districtPts: 'fw-district-pts',
  khorooCells: 'fw-khoroo-cells',
  khorooPts: 'fw-khoroo-pts',
  settle: 'fw-settle',
  heat: 'fw-heat-pts',
  ger: 'fw-ger-grid',
  stations: 'fw-stations',
  coverage: 'fw-coverage',
  hospitals: 'fw-hospitals',
  incidents: 'fw-incidents',
  wind: 'fw-wind',
  firms: 'fw-firms',
} as const;

export const GROUP_LAYERS: Record<LayerGroup, string[]> = {
  hillshade: ['fw-hillshade'],
  ger: ['fw-ger-fill'],
  heat: ['fw-heat'],
  district: ['fw-district-fill', 'fw-district-line', 'fw-district-labels'],
  khoroo: ['fw-settle-fill', 'fw-khoroo-fill', 'fw-khoroo-line', 'fw-khoroo-labels'],
  unpaved: ['fw-unpaved'],
  coverage: ['fw-coverage-fill', 'fw-coverage-line'],
  buildings3d: ['fw-buildings-3d'],
  incidents: ['fw-incidents'],
  hospitals: ['fw-hospitals'],
  stations: ['fw-stations-halo', 'fw-stations'],
  wind: ['fw-wind'],
  firms: ['fw-firms-glow', 'fw-firms'],
};

/* ------------------------------------------------------------------ */
/* Icons drawn on canvas (no emoji → identical on every OS)            */
/* ------------------------------------------------------------------ */

const FLAME =
  'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z';

function drawIcon(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) {
  const ratio = 2;
  const c = document.createElement('canvas');
  c.width = c.height = size * ratio;
  const ctx = c.getContext('2d')!;
  ctx.scale(ratio, ratio);
  draw(ctx, size);
  return { image: ctx.getImageData(0, 0, size * ratio, size * ratio), pixelRatio: ratio };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function registerIcons(map: MLMap) {
  const add = (name: string, icon: ReturnType<typeof drawIcon>) => {
    if (map.hasImage(name)) map.removeImage(name);
    map.addImage(name, icon.image, { pixelRatio: icon.pixelRatio });
  };
  const station = (verified: boolean) =>
    drawIcon(30, (ctx, s) => {
      roundRect(ctx, 2, 2, s - 4, s - 4, 8);
      ctx.fillStyle = verified ? '#C3123A' : '#6b7280';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      if (!verified) ctx.setLineDash([3, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.save();
      ctx.translate(s / 2 - 9, s / 2 - 10);
      ctx.scale(0.75, 0.75);
      ctx.fillStyle = '#fff';
      ctx.fill(new Path2D(FLAME));
      ctx.restore();
    });
  add('fw-station', station(true));
  add('fw-station-ref', station(false));
  add(
    'fw-hospital',
    drawIcon(22, (ctx, s) => {
      roundRect(ctx, 1.5, 1.5, s - 3, s - 3, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#1d4ed8';
      ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(s / 2 - 2, 5, 4, s - 10);
      ctx.fillRect(5, s / 2 - 2, s - 10, 4);
    })
  );
  add(
    'fw-arrow',
    drawIcon(32, (ctx, s) => {
      ctx.translate(s / 2, s / 2);
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(8, 6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-8, 6);
      ctx.closePath();
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#0b1020';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    })
  );
}

/* ------------------------------------------------------------------ */
/* Layer definitions                                                    */
/* ------------------------------------------------------------------ */

const stateCase = (selected: number, hover: number, base: number) => [
  'case',
  ['boolean', ['feature-state', 'selected'], false],
  selected,
  ['boolean', ['feature-state', 'hover'], false],
  hover,
  base,
];

const zoomInterp = (stops: Array<[number, number]>) =>
  ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as unknown as ExpressionSpecification;

type Slot = 'under-roads' | 'under-labels' | 'top';

function layerSpecs(dark: boolean): Array<{ spec: LayerSpecification; onTop?: boolean; needsOmt?: boolean; slot?: Slot }> {
  const lineCol = dark ? 'rgba(226,232,255,0.55)' : 'rgba(15,23,42,0.55)';
  const halo = dark ? 'rgba(8,12,24,0.92)' : 'rgba(255,255,255,0.95)';
  const text = dark ? '#eef2ff' : '#0f172a';
  return [
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-hillshade',
        type: 'hillshade',
        source: HILLSHADE_SOURCE_ID,
        paint: {
          'hillshade-exaggeration': dark ? 0.45 : 0.3,
          'hillshade-shadow-color': dark ? '#000814' : '#5b6170',
          'hillshade-highlight-color': dark ? '#3b4a6b' : '#ffffff',
          'hillshade-accent-color': dark ? '#141c30' : '#7a8190',
        },
        layout: { visibility: 'none' },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-ger-fill',
        type: 'fill',
        source: SRC.ger,
        minzoom: 8,
        paint: {
          'fill-color': [
            'interpolate',
            ['linear'],
            ['get', 'ger'],
            3,
            '#fde7a6',
            30,
            '#f7a541',
            90,
            '#d9541a',
            200,
            '#7c1d0c',
          ],
          'fill-opacity': zoomInterp([
            [9, 0.7],
            [14, 0.45],
          ]),
          'fill-outline-color': 'rgba(0,0,0,0)',
        },
        layout: { visibility: 'none' },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-district-fill',
        type: 'fill',
        source: SRC.districts,
        paint: {
          'fill-color': riskColorExpression(),
          'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.34, 0.2],
        },
        layout: { visibility: 'none' },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-khoroo-fill',
        type: 'fill',
        source: SRC.khorooCells,
        paint: {
          'fill-color': riskColorExpression(),
          // zoom must be the top-level input; feature-state goes inside each stop.
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['zoom'],
            9,
            stateCase(dark ? 0.42 : 0.38, dark ? 0.3 : 0.26, dark ? 0.14 : 0.12),
            15,
            stateCase(dark ? 0.3 : 0.26, dark ? 0.2 : 0.16, dark ? 0.06 : 0.05),
          ] as unknown as ExpressionSpecification,
        },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-settle-fill',
        type: 'circle',
        source: SRC.settle,
        maxzoom: 16.5,
        paint: {
          'circle-color': riskColorExpression(),
          // ~450 m grid cell: radius doubles per zoom level; size also encodes building density.
          'circle-radius': [
            'interpolate',
            ['exponential', 2],
            ['zoom'],
            9,
            ['*', 1.25, ['+', 0.5, ['*', 0.5, ['get', 'd']]]],
            16,
            ['*', 160, ['+', 0.5, ['*', 0.5, ['get', 'd']]]],
          ],
          // starts at 0 and fades in (see SETTLE_OPACITY) once the real grid has loaded
          'circle-opacity': 0,
          'circle-opacity-transition': { duration: 700, delay: 0 },
          'circle-color-transition': { duration: 400, delay: 0 },
          'circle-blur': 0.15,
          'circle-pitch-alignment': 'map',
        },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-heat',
        type: 'heatmap',
        source: SRC.heat,
        maxzoom: 16,
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-intensity': zoomInterp([
            [8, 0.7],
            [12, 1.2],
            [15, 2],
          ]),
          'heatmap-radius': zoomInterp([
            [8, 6],
            [11, 14],
            [13, 26],
            [15, 52],
          ]),
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.15,
            'rgba(242,177,15,0.25)',
            0.4,
            'rgba(242,177,15,0.7)',
            0.65,
            RISK_COLORS.high,
            0.9,
            RISK_COLORS.very_high,
            1,
            '#7a0019',
          ] as unknown as ExpressionSpecification,
          'heatmap-opacity': zoomInterp([
            [8, 0.9],
            [15, 0.6],
            [16, 0],
          ]),
        },
        layout: { visibility: 'none' },
      },
    },
    {
      needsOmt: true,
      spec: {
        id: 'fw-unpaved',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 11,
        filter: ['==', ['get', 'surface'], 'unpaved'],
        paint: {
          'line-color': '#ff8a3d',
          'line-width': zoomInterp([
            [11, 0.8],
            [14, 2.2],
            [17, 5],
          ]),
          'line-dasharray': [2, 1.2],
          'line-opacity': 0.9,
        },
        layout: { visibility: 'none', 'line-cap': 'round' },
      },
    },
    {
      slot: 'under-roads',
      spec: {
        id: 'fw-coverage-fill',
        type: 'fill',
        source: SRC.coverage,
        paint: {
          'fill-color': ['case', ['==', ['get', 'km'], 3], '#1BA784', '#38bdf8'],
          'fill-opacity': 0.06,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      spec: {
        id: 'fw-coverage-line',
        type: 'line',
        source: SRC.coverage,
        paint: {
          'line-color': ['case', ['==', ['get', 'km'], 3], '#1BA784', '#38bdf8'],
          'line-width': 1.2,
          'line-dasharray': [3, 2],
          'line-opacity': 0.8,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      spec: {
        id: 'fw-khoroo-line',
        type: 'line',
        source: SRC.khorooCells,
        minzoom: 10,
        paint: {
          'line-color': [
            'case',
            ['boolean', ['feature-state', 'selected'], false],
            dark ? '#ffffff' : '#0f172a',
            lineCol,
          ] as unknown as ExpressionSpecification,
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            10,
            ['case', ['boolean', ['feature-state', 'selected'], false], 2.5, 0.3],
            14,
            ['case', ['boolean', ['feature-state', 'selected'], false], 3.5, 1],
          ] as unknown as ExpressionSpecification,
          'line-opacity': zoomInterp([
            [10, 0.3],
            [13, 0.7],
          ]),
        },
      },
    },
    {
      spec: {
        id: 'fw-district-line',
        type: 'line',
        source: SRC.districts,
        paint: {
          'line-color': dark ? '#c7d2fe' : '#1e293b',
          'line-width': zoomInterp([
            [8, 1.2],
            [13, 2.4],
          ]),
          'line-opacity': 0.85,
        },
      },
    },
    {
      spec: {
        id: 'fw-buildings-3d',
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 13,
        paint: {
          'fill-extrusion-color': [
            'interpolate',
            ['linear'],
            ['coalesce', ['get', 'render_height'], 4],
            0,
            dark ? '#26304d' : '#d9dee8',
            12,
            dark ? '#34426b' : '#c4cbd9',
            40,
            dark ? '#5468a8' : '#9aa6c2',
            100,
            dark ? '#93a7ff' : '#6b7a9f',
          ] as unknown as ExpressionSpecification,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 4],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.9,
          'fill-extrusion-vertical-gradient': true,
        },
        layout: { visibility: 'none' },
      },
      needsOmt: true,
    },
    {
      onTop: true,
      spec: {
        id: 'fw-incidents',
        type: 'circle',
        source: SRC.incidents,
        minzoom: 8,
        paint: {
          'circle-radius': zoomInterp([
            [9, 3.5],
            [14, 7],
          ]),
          'circle-color': ['match', ['get', 'severity'], 'critical', RISK_COLORS.very_high, RISK_COLORS.high],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-hospitals',
        type: 'symbol',
        source: SRC.hospitals,
        minzoom: 10,
        layout: {
          visibility: 'none',
          'icon-image': 'fw-hospital',
          'icon-size': zoomInterp([
            [10, 0.7],
            [15, 1],
          ]),
          'icon-allow-overlap': true,
          'text-field': ['step', ['zoom'], '', 14, ['get', 'name']],
          'text-font': LABEL_FONT,
          'text-size': 11,
          'text-offset': [0, 1.3],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.4 },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-stations-halo',
        type: 'circle',
        source: SRC.stations,
        paint: {
          'circle-radius': zoomInterp([
            [8, 9],
            [14, 18],
          ]),
          'circle-color': 'rgba(195,18,58,0.18)',
          'circle-stroke-color': 'rgba(195,18,58,0.55)',
          'circle-stroke-width': 1,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-stations',
        type: 'symbol',
        source: SRC.stations,
        layout: {
          visibility: 'none',
          'icon-image': ['case', ['get', 'verified'], 'fw-station', 'fw-station-ref'],
          'icon-size': zoomInterp([
            [8, 0.7],
            [14, 1],
          ]),
          'icon-allow-overlap': true,
          'text-field': ['step', ['zoom'], '', 12, ['get', 'code']],
          'text-font': LABEL_FONT_BOLD,
          'text-size': 11,
          'text-offset': [0, 1.5],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.5 },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-khoroo-labels',
        type: 'symbol',
        source: SRC.khorooPts,
        minzoom: 12,
        layout: {
          'text-field': ['get', 'label'],
          'text-font': LABEL_FONT_BOLD,
          'text-size': zoomInterp([
            [12, 10],
            [15, 13],
          ]),
          'text-allow-overlap': false,
          'text-padding': 4,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 1.6 },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-district-labels',
        type: 'symbol',
        source: SRC.districtPts,
        maxzoom: 12.5,
        layout: {
          'text-field': ['format', ['get', 'name'], { 'font-scale': 1 }, '\n', {}, ['to-string', ['get', 'score']], { 'font-scale': 0.8 }],
          'text-font': LABEL_FONT_BOLD,
          'text-size': zoomInterp([
            [8, 11],
            [12, 15],
          ]),
          'text-letter-spacing': 0.03,
        },
        paint: { 'text-color': text, 'text-halo-color': halo, 'text-halo-width': 2 },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-firms-glow',
        type: 'circle',
        source: SRC.firms,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 8, 14, 22],
          'circle-color': '#ff3d00',
          'circle-opacity': 0.25,
          'circle-blur': 0.8,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-firms',
        type: 'circle',
        source: SRC.firms,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3.5, 14, 7],
          'circle-color': '#ffb300',
          'circle-stroke-color': '#7a0019',
          'circle-stroke-width': 1.5,
        },
        layout: { visibility: 'none' },
      },
    },
    {
      onTop: true,
      spec: {
        id: 'fw-wind',
        type: 'symbol',
        source: SRC.wind,
        layout: {
          visibility: 'none',
          'icon-image': 'fw-arrow',
          'icon-rotate': ['get', 'to'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-size': ['interpolate', ['linear'], ['get', 'speed'], 0, 0.6, 30, 1.25],
          'text-field': ['get', 'label'],
          'text-font': LABEL_FONT_BOLD,
          'text-size': 11,
          'text-offset': [0, 1.6],
          'text-allow-overlap': true,
        },
        paint: { 'text-color': '#bae6fd', 'text-halo-color': '#0b1020', 'text-halo-width': 1.5 },
      },
    },
  ];
}

export const SETTLE_OPACITY = zoomInterp([
  [9, 1],
  [13, 0.85],
  [14.5, 0.35],
  [16, 0],
]);

const SOURCE_IDS = Object.values(SRC);

/**
 * Adds every FIREWATCH source + layer to the current style (idempotent).
 * Called after each `style.load` because `setStyle` wipes custom layers.
 */
export function ensureOverlays(map: MLMap, dark: boolean) {
  for (const id of SOURCE_IDS) {
    if (!map.getSource(id)) {
      map.addSource(id, { type: 'geojson', data: EMPTY_FC, promoteId: 'id' });
    }
  }
  registerIcons(map);
  const style = map.getStyle();
  const firstSymbol = style.layers.find((l) => l.type === 'symbol')?.id;
  // Risk fills go under the road network so streets stay crisp on top of the colour.
  const firstRoad = style.layers.find(
    (l) => /^(tunnel|road|bridge|highway|building|aeroway)/.test(l.id) || (l as { 'source-layer'?: string })['source-layer'] === 'transportation'
  )?.id;
  const hasOmt = Boolean(map.getSource('openmaptiles'));
  for (const { spec, onTop, needsOmt, slot } of layerSpecs(dark)) {
    if (map.getLayer(spec.id)) continue;
    if (needsOmt && !hasOmt) continue;
    if (spec.type === 'hillshade' && !map.getSource(HILLSHADE_SOURCE_ID)) continue;
    const before = onTop ? undefined : slot === 'under-roads' ? firstRoad ?? firstSymbol : firstSymbol;
    map.addLayer(spec, before && map.getLayer(before) ? before : undefined);
  }
  // Our own 3D buildings replace the basemap's; hide the basemap copy to avoid z-fighting.
  for (const id of ['building-3d', 'building_3d']) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none');
  }
}

export function setSourceData(map: MLMap, id: string, data: GeoJSON.FeatureCollection) {
  const src = map.getSource(id) as GeoJSONSource | undefined;
  src?.setData(data);
}

export function setGroupVisible(map: MLMap, group: LayerGroup, visible: boolean) {
  for (const id of GROUP_LAYERS[group]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
}

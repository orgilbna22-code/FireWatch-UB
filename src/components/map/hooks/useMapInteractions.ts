import { useEffect, useRef } from 'react';
import type { Map as MLMap, MapLayerMouseEvent } from 'maplibre-gl';
import { maplibre } from '../core/maplibreLoader';
import { SRC } from '../layers/overlays';
import { escapeHtml } from '../../../utils/safeHtml';
import { RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN } from '../mapTheme';
import { riskLevelFromScore } from '../../../utils/riskEngine';
import type { KhorooData, DistrictData } from '../../../types';

interface Args {
  map: MLMap | null;
  styleRevision: number;
  isMn: boolean;
  enabled: boolean;
  khorooById: Map<string, KhorooData>;
  districtById: Map<string, DistrictData>;
  scoreOverride?: Map<string, number>;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  /** `at` = the exact clicked point [lng, lat] (used for response distances). */
  onSelectKhoroo: (id: string, at?: [number, number]) => void;
  onSelectDistrict: (id: string) => void;
}

/**
 * Hover tooltip (DOM, updated without React renders, rAF-throttled),
 * feature-state hover, and click selection / popups.
 */
export function useMapInteractions(a: Args) {
  const latest = useRef(a);
  latest.current = a;

  useEffect(() => {
    const map = a.map;
    if (!map || a.styleRevision === 0) return;
    let hoverId: string | number | null = null;
    let hoverSrc: string | null = null;
    let raf = 0;
    let pending: MapLayerMouseEvent | null = null;
    const popup = new (maplibre().Popup)({ closeButton: true, closeOnClick: true, maxWidth: '260px', offset: 14 });

    const clearHover = () => {
      if (hoverId !== null && hoverSrc && map.getSource(hoverSrc)) {
        map.setFeatureState({ source: hoverSrc, id: hoverId }, { hover: false });
      }
      hoverId = null;
      hoverSrc = null;
      const tip = latest.current.tooltipRef.current;
      if (tip) tip.style.opacity = '0';
      map.getCanvas().style.cursor = '';
    };

    // One map-level hover handler: pick the most specific feature under the cursor
    // (settlement dot > khoroo cell > district), rAF-throttled, DOM tooltip (no React render).
    const HOVER_LAYERS = ['fw-settle-fill', 'fw-khoroo-fill', 'fw-district-fill'];
    const renderHover = () => {
      raf = 0;
      const e = pending;
      if (!e || !latest.current.enabled) return;
      const layers = HOVER_LAYERS.filter((l) => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none');
      const feats = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
      const dot = feats.find((f) => f.layer.id === 'fw-settle-fill');
      const cell = feats.find((f) => f.layer.id === 'fw-khoroo-fill');
      const dist = feats.find((f) => f.layer.id === 'fw-district-fill');
      const kid = (dot?.properties?.kid as string | undefined) ?? (cell?.properties?.id as string | undefined);
      const src = kid ? SRC.khorooCells : dist ? SRC.districts : null;
      const id: string | null = kid ?? ((dist?.properties?.id as string | undefined) ?? null);
      if (!src || id == null) {
        clearHover();
        return;
      }
      if (id !== hoverId || src !== hoverSrc) {
        clearHover();
        if (map.getSource(src)) map.setFeatureState({ source: src, id }, { hover: true });
        hoverId = id;
        hoverSrc = src;
      }
      map.getCanvas().style.cursor = 'pointer';
      const tip = latest.current.tooltipRef.current;
      if (!tip) return;
      const { isMn, khorooById, districtById, scoreOverride } = latest.current;
      let html = '';
      if (src === SRC.khorooCells) {
        const k = khorooById.get(String(id));
        if (!k) return;
        const d = districtById.get(k.districtId);
        const score = scoreOverride?.get(k.id) ?? k.riskScore;
        const lvl = riskLevelFromScore(score);
        const all = Number(dot?.properties?.all ?? 0);
        const ger = Number(dot?.properties?.ger ?? 0);
        html = `<span class="fw-tip-dot" style="background:${RISK_COLORS[lvl]}"></span>
          <span class="fw-tip-main"><b>${escapeHtml(isMn ? `${d?.nameMn ?? ''} · ${k.khorooNumber}-р хороо` : `${d?.nameEn ?? ''} · Khoroo ${k.khorooNumber}`)}</b>
          <span class="fw-tip-sub">${isMn ? RISK_LABEL_MN[lvl] : RISK_LABEL_EN[lvl]} · <span class="fw-badge fw-badge--model">${isMn ? 'ЗАГВАР' : 'MODELLED'}</span>${
            all
              ? `<br/>${isMn ? 'Энэ нүдэнд' : 'This cell'}: ${all} ${isMn ? 'барилга' : 'buildings'}, ${ger} ${isMn ? 'гэр' : 'gers'} <span class="fw-badge fw-badge--real">OSM</span>`
              : ''
          }</span></span>
          <span class="fw-tip-score fw-num" style="color:${RISK_COLORS[lvl]}">${score}</span>`;
      } else {
        const d = districtById.get(String(id));
        if (!d) return;
        const lvl = riskLevelFromScore(d.riskScore);
        html = `<span class="fw-tip-dot" style="background:${RISK_COLORS[lvl]}"></span>
          <span class="fw-tip-main"><b>${escapeHtml(isMn ? `${d.nameMn} дүүрэг` : `${d.nameEn} District`)}</b></span>
          <span class="fw-tip-score fw-num" style="color:${RISK_COLORS[lvl]}">${d.riskScore}</span>`;
      }
      tip.innerHTML = html;
      tip.style.transform = `translate(${Math.round(e.point.x + 16)}px, ${Math.round(e.point.y + 16)}px)`;
      tip.style.opacity = '1';
    };

    const onMove = (e: MapLayerMouseEvent) => {
      pending = e;
      if (!raf) raf = requestAnimationFrame(renderHover);
    };

    const onKhorooClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id;
      if (id && latest.current.enabled) latest.current.onSelectKhoroo(String(id), [e.lngLat.lng, e.lngLat.lat]);
    };
    const onDistrictClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.properties?.id;
      if (id && latest.current.enabled) latest.current.onSelectDistrict(String(id));
    };
    const onStationClick = (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as { name?: string; code?: string; verified?: boolean } | undefined;
      if (!p) return;
      const { isMn } = latest.current;
      popup
        .setLngLat(e.lngLat)
        .setHTML(
          `<b>${escapeHtml(p.name ?? '')}</b><br/><span class="fw-badge ${p.verified ? 'fw-badge--real' : 'fw-badge--demo'}">${
            p.verified ? (isMn ? 'OSM БАТАЛГААЖСАН' : 'OSM VERIFIED') : isMn ? 'БАТАЛГААЖААГҮЙ' : 'UNVERIFIED'
          }</span>`
        )
        .addTo(map);
    };
    const onHospitalClick = (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as { name?: string } | undefined;
      if (!p) return;
      popup
        .setLngLat(e.lngLat)
        .setHTML(`<b>${escapeHtml(p.name ?? '')}</b><br/><span class="fw-badge fw-badge--real">OSM</span>`)
        .addTo(map);
    };
    const onIncidentClick = (e: MapLayerMouseEvent) => {
      const p = e.features?.[0]?.properties as { date?: string; cause?: string } | undefined;
      if (!p) return;
      const { isMn } = latest.current;
      popup
        .setLngLat(e.lngLat)
        .setHTML(
          `<span class="fw-badge fw-badge--demo">${isMn ? 'ЖИШЭЭ' : 'DEMO'}</span><br/><b>${escapeHtml(p.date ?? '')}</b> — ${escapeHtml(p.cause ?? '')}`
        )
        .addTo(map);
    };
    const pointer = () => (map.getCanvas().style.cursor = 'pointer');
    const unpointer = () => (map.getCanvas().style.cursor = '');

    map.on('mousemove', onMove as never);
    map.getCanvas().addEventListener('mouseleave', clearHover);
    map.on('click', 'fw-khoroo-fill', onKhorooClick);
    map.on('click', 'fw-district-fill', onDistrictClick);
    map.on('click', 'fw-stations', onStationClick);
    map.on('click', 'fw-hospitals', onHospitalClick);
    map.on('click', 'fw-incidents', onIncidentClick);
    for (const l of ['fw-stations', 'fw-hospitals', 'fw-incidents']) {
      map.on('mouseenter', l, pointer);
      map.on('mouseleave', l, unpointer);
    }
    map.on('movestart', clearHover);

    return () => {
      cancelAnimationFrame(raf);
      popup.remove();
      map.off('mousemove', onMove as never);
      map.getCanvas().removeEventListener('mouseleave', clearHover);
      map.off('click', 'fw-khoroo-fill', onKhorooClick);
      map.off('click', 'fw-district-fill', onDistrictClick);
      map.off('click', 'fw-stations', onStationClick);
      map.off('click', 'fw-hospitals', onHospitalClick);
      map.off('click', 'fw-incidents', onIncidentClick);
      for (const l of ['fw-stations', 'fw-hospitals', 'fw-incidents']) {
        map.off('mouseenter', l, pointer);
        map.off('mouseleave', l, unpointer);
      }
      map.off('movestart', clearHover);
    };
  }, [a.map, a.styleRevision]);
}

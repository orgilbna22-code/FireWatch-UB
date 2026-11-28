import type { DataBadge } from '../mapTheme';
import type { LayerGroup } from './overlays';

export type CatalogId = LayerGroup | 'hydrants' | 'terrain';

export interface LayerInfo {
  id: CatalogId;
  section: 'risk' | 'exposure' | 'response' | 'environment';
  titleMn: string;
  titleEn: string;
  descMn: string;
  descEn: string;
  badge: DataBadge;
  sourceMn: string;
  sourceEn: string;
  /** Which timestamp to show: OSM extract date, live weather fetch, or "computed now". */
  stamp: 'osm' | 'weather' | 'computed' | 'static' | 'none';
  /** Layer cannot be enabled (no open data / not configured). */
  unavailableMn?: string;
  unavailableEn?: string;
  /** Only meaningful in 3D mode. */
  only3d?: boolean;
}

export const LAYER_CATALOG: LayerInfo[] = [
  {
    id: 'khoroo',
    section: 'risk',
    titleMn: 'Хорооны эрсдэл',
    titleEn: 'Khoroo risk',
    descMn: '204 хорооны эрсдэлийн индекс. Хил нь ойролцоо (Вороной), албан ёсны биш.',
    descEn: '204 khoroo risk index. Cells are approximate (Voronoi), not official borders.',
    badge: 'MODELLED',
    sourceMn: 'FIREWATCH загвар + Open-Meteo',
    sourceEn: 'FIREWATCH model + Open-Meteo',
    stamp: 'weather',
  },
  {
    id: 'district',
    section: 'risk',
    titleMn: 'Дүүргийн хил ба эрсдэл',
    titleEn: 'District borders & risk',
    descMn: '9 дүүргийн бодит хил (OSM). Эрсдэлийн оноо загварчилсан.',
    descEn: 'Real borders of the 9 districts (OSM). Scores are modelled.',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap (хил) · загвар (оноо)',
    sourceEn: 'OpenStreetMap (borders) · model (scores)',
    stamp: 'osm',
  },
  {
    id: 'heat',
    section: 'risk',
    titleMn: 'Эрсдэлийн дулааны гадаргуу',
    titleEn: 'Risk heat surface',
    descMn: 'Хорооны оноог барилгын нягтралаар жигнэсэн — зөвхөн хүн амьдардаг газар харагдана.',
    descEn: 'Khoroo scores weighted by building density — only where people live.',
    badge: 'MODELLED',
    sourceMn: 'Загвар × OSM барилга',
    sourceEn: 'Model × OSM buildings',
    stamp: 'computed',
  },
  {
    id: 'ger',
    section: 'exposure',
    titleMn: 'Гэр хорооллын нягтрал',
    titleEn: 'Ger density',
    descMn: 'OSM-д зурагдсан гэрийн тоо (~450 м нүд). Зураглал бүрэн биш байж болно.',
    descEn: 'Gers mapped in OSM per ~450 m cell. Mapping may be incomplete.',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap · building=ger',
    sourceEn: 'OpenStreetMap · building=ger',
    stamp: 'osm',
  },
  {
    id: 'unpaved',
    section: 'response',
    titleMn: 'Шороон зам (нэвтрэх хүндрэл)',
    titleEn: 'Unpaved roads (access)',
    descMn: 'Хатуу хучилтгүй замууд — галын машин удаашрах магадлалтай. z11+ дээр харагдана.',
    descEn: 'Unpaved roads where fire trucks slow down. Visible from z11.',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap · OpenFreeMap',
    sourceEn: 'OpenStreetMap · OpenFreeMap',
    stamp: 'static',
  },
  {
    id: 'stations',
    section: 'response',
    titleMn: 'Гал унтраах ангиуд',
    titleEn: 'Fire stations',
    descMn: 'Улаан = OSM-оор баталгаажсан байршил; саарал тасархай = баталгаажаагүй.',
    descEn: 'Red = OSM-verified position; grey dashed = unverified.',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap · amenity=fire_station',
    sourceEn: 'OpenStreetMap · amenity=fire_station',
    stamp: 'osm',
  },
  {
    id: 'coverage',
    section: 'response',
    titleMn: 'Хүрэх тойрог (3 / 5 км)',
    titleEn: 'Coverage rings (3 / 5 km)',
    descMn: 'Шулуун зайн тойрог — бодит замын хугацаа биш.',
    descEn: 'Straight-line rings — not real drive time.',
    badge: 'MODELLED',
    sourceMn: 'Тооцоолол',
    sourceEn: 'Computed',
    stamp: 'none',
  },
  {
    id: 'hospitals',
    section: 'response',
    titleMn: 'Эмнэлгүүд',
    titleEn: 'Hospitals',
    descMn: 'OSM-д бүртгэлтэй эмнэлгүүд.',
    descEn: 'Hospitals mapped in OSM.',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap · amenity=hospital',
    sourceEn: 'OpenStreetMap · amenity=hospital',
    stamp: 'osm',
  },
  {
    id: 'hydrants',
    section: 'response',
    titleMn: 'Гал усны цорго (гидрант)',
    titleEn: 'Fire hydrants',
    descMn: 'Нээлттэй өгөгдөл байхгүй: OSM-д УБ-ын гидрант 0 бүртгэлтэй.',
    descEn: 'No open data: OSM has 0 hydrants mapped in UB.',
    badge: 'OFF',
    sourceMn: 'OpenStreetMap (0 цэг)',
    sourceEn: 'OpenStreetMap (0 points)',
    stamp: 'osm',
    unavailableMn: 'Өгөгдөл алга — ОБЕГ/УСУГ-тай хамтарвал нэмнэ',
    unavailableEn: 'No data — needs NEMA/USUG partnership',
  },
  {
    id: 'incidents',
    section: 'risk',
    titleMn: 'Түүхэн дуудлага (жишээ)',
    titleEn: 'Historical calls (sample)',
    descMn: 'Зөвхөн жишээ өгөгдөл — бодит дуудлага биш.',
    descEn: 'Illustrative sample only — not real calls.',
    badge: 'DEMO',
    sourceMn: 'Жишээ өгөгдөл',
    sourceEn: 'Demo data',
    stamp: 'none',
  },
  {
    id: 'wind',
    section: 'environment',
    titleMn: 'Салхи (шууд)',
    titleEn: 'Wind (live)',
    descMn: 'Дүүрэг бүрийн салхины чиглэл, хурд. Хөдөлгөөнт урсгал.',
    descEn: 'Per-district wind direction and speed, animated flow.',
    badge: 'REAL',
    sourceMn: 'Open-Meteo (9 цэг)',
    sourceEn: 'Open-Meteo (9 points)',
    stamp: 'weather',
  },
  {
    id: 'firms',
    section: 'environment',
    titleMn: 'Хиймэл дагуулын галын цэг (NASA FIRMS)',
    titleEn: 'Satellite hotspots (NASA FIRMS)',
    descMn: 'VIIRS/MODIS идэвхтэй галын цэг. Серверт FIRMS_MAP_KEY шаардлагатай.',
    descEn: 'VIIRS/MODIS active fire detections. Needs server FIRMS_MAP_KEY.',
    badge: 'REAL',
    sourceMn: 'NASA FIRMS',
    sourceEn: 'NASA FIRMS',
    stamp: 'none',
  },
  {
    id: 'hillshade',
    section: 'environment',
    titleMn: 'Газрын гадаргын сүүдэр',
    titleEn: 'Terrain hillshade',
    descMn: 'УБ-ын хөндий, уулс — утаа ба салхинд нөлөөтэй.',
    descEn: 'UB valley & mountains — shapes smoke and wind.',
    badge: 'REAL',
    sourceMn: 'Mapzen Terrarium DEM (AWS)',
    sourceEn: 'Mapzen Terrarium DEM (AWS)',
    stamp: 'static',
  },
  {
    id: 'terrain',
    section: 'environment',
    titleMn: '3D газрын гадарга (хүнд)',
    titleEn: '3D terrain (heavy)',
    descMn: 'УБ-ын хөндий, уулсыг 3D-ээр. Хүчтэй видео карттай компьютерт зориулсан.',
    descEn: 'UB valley and mountains in 3D. For computers with a strong GPU.',
    badge: 'REAL',
    sourceMn: 'Mapzen Terrarium DEM (AWS)',
    sourceEn: 'Mapzen Terrarium DEM (AWS)',
    stamp: 'static',
    only3d: true,
  },
  {
    id: 'buildings3d',
    section: 'environment',
    titleMn: '3D барилга',
    titleEn: '3D buildings',
    descMn: 'OSM барилгын өндрөөр (z13+).',
    descEn: 'OSM building heights (z13+).',
    badge: 'REAL',
    sourceMn: 'OpenStreetMap · OpenFreeMap',
    sourceEn: 'OpenStreetMap · OpenFreeMap',
    stamp: 'static',
    only3d: true,
  },
];

export const SECTION_TITLES: Record<LayerInfo['section'], { mn: string; en: string }> = {
  risk: { mn: 'Эрсдэл', en: 'Risk' },
  exposure: { mn: 'Өртөмтгий байдал', en: 'Exposure' },
  response: { mn: 'Хариу арга хэмжээ', en: 'Response' },
  environment: { mn: 'Орчин', en: 'Environment' },
};

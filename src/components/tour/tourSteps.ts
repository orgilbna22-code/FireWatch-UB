import type { ActiveTab } from '../../types';

export type TourAction =
  | { type: 'overview' }
  | { type: 'selectTop'; districtId: string }
  | { type: 'time' }
  | { type: 'tactical'; districtId: string }
  | { type: 'exit' }
  | { type: 'selectKhoroo'; id: string }
  | { type: 'locate' }
  | { type: 'flyover' };

export interface TourStat {
  n: number;
  suffix?: string;
  mn: string;
  en: string;
  badge: 'REAL' | 'MODELLED' | 'DEMO';
  /** Replace `n` with a live value at render time. */
  live?: 'realIncidents';
}

export interface TourStep {
  /** `slide` = full-screen cinematic card over the (pre-loaded) map; `map` = caption over the live map. */
  kind: 'slide' | 'map';
  tab: ActiveTab;
  action?: TourAction;
  ms: number;
  eyebrowMn?: string;
  eyebrowEn?: string;
  titleMn: string;
  titleEn: string;
  bodyMn: string;
  bodyEn: string;
  stats?: TourStat[];
  columns?: Array<{ titleMn: string; titleEn: string; itemsMn: string[]; itemsEn: string[] }>;
  emergency?: boolean;
}

/**
 * ~2-minute guided story for a classroom: problem → data → map → khoroo →
 * 48 h → 3D simulation → honest ML → who uses it → 101/105.
 * Every number shown is either a REAL count of open data or labelled.
 */
export const TOUR_STEPS: TourStep[] = [
  {
    kind: 'slide',
    tab: 'map',
    action: { type: 'exit' },
    ms: 12000,
    eyebrowMn: '01 · Асуудал',
    eyebrowEn: '01 · The problem',
    titleMn: 'Өвөл. Гэр хороолол. Гал.',
    titleEn: 'Winter. Ger districts. Fire.',
    bodyMn: 'Халаалтын улиралд зуух, яндан, халуун үнс гал гарах гол эх үүсвэр болдог. Гал гарахаас ӨМНӨ хаана эрсдэл өндөр байгааг мэдвэл урьдчилан сэргийлж болно.',
    bodyEn: 'In the heating season, stoves, flues and hot ash become the main ignition sources. Knowing where risk is high BEFORE a fire lets us prevent it.',
    stats: [
      { n: 35175, mn: 'гэр OSM-д зурагдсан', en: 'gers mapped in OSM', badge: 'REAL' },
      { n: 204, mn: 'хороо', en: 'khoroos', badge: 'REAL' },
      { n: 9, mn: 'дүүрэг', en: 'districts', badge: 'REAL' },
    ],
  },
  {
    kind: 'slide',
    tab: 'map',
    ms: 12000,
    eyebrowMn: '02 · Өгөгдөл',
    eyebrowEn: '02 · Data',
    titleMn: 'Бодит, нээлттэй, шалгаж болохуйц.',
    titleEn: 'Real, open, checkable.',
    bodyMn: 'OpenStreetMap-ийн барилга, хил, ангиуд; Open-Meteo-гийн шууд ба 48 цагийн цаг агаар. Тоо бүр БОДИТ, ЗАГВАР, ЖИШЭЭ гэсэн шошготой.',
    bodyEn: 'OpenStreetMap buildings, borders and stations; live and 48-hour Open-Meteo weather. Every number is labelled REAL, MODELLED or DEMO.',
    stats: [
      { n: 320444, mn: 'барилга', en: 'buildings', badge: 'REAL' },
      { n: 48, suffix: ' ц', mn: 'цагийн урьдчилсан мэдээ', en: 'hour forecast', badge: 'REAL' },
      { n: 12, mn: 'гал командын анги', en: 'fire stations', badge: 'REAL' },
    ],
  },
  {
    kind: 'map',
    tab: 'map',
    action: { type: 'flyover' },
    ms: 14000,
    titleMn: 'Эрсдэлийн газрын зураг',
    titleEn: 'The risk map',
    bodyMn: 'Цэг бүр OSM барилгатай ~450 м нүд. Өнгө = эрсдэл, хэмжээ = барилгын нягтрал. Уулс будагдахгүй — зөвхөн хүн амьдардаг газар.',
    bodyEn: 'Each dot is a ~450 m cell with real buildings. Colour = risk, size = density. Mountains stay empty — only where people live.',
  },
  {
    kind: 'map',
    tab: 'map',
    action: { type: 'selectTop', districtId: 'bayanzurkh' },
    ms: 16000,
    titleMn: '"Миний хороо хэр эрсдэлтэй вэ?"',
    titleEn: '"How risky is my khoroo?"',
    bodyMn: '3 товшилтоор: оноо, ЯАГААД гэдэг шалтгаан (тоогоор), ойрын анги ба ирэх хугацаа, цаг агаар, юу хийх зөвлөмж. Карт болгон хуваалцана.',
    bodyEn: 'In 3 taps: the score, WHY (with numbers), nearest station and ETA, weather, what to do. Shareable as a card.',
  },
  {
    kind: 'map',
    tab: 'map',
    action: { type: 'time' },
    ms: 14000,
    titleMn: 'Ирэх 48 цаг',
    titleEn: 'The next 48 hours',
    bodyMn: 'Бодит урьдчилсан мэдээгээр эрсдэл цаг тутам хэрхэн өөрчлөгдөхийг тоглуулна — оройн зуух галлах цагт гэр хороолол өндөрсдөг.',
    bodyEn: 'Replays hour-by-hour risk from the real forecast — ger areas peak at evening stove hours.',
  },
  {
    kind: 'map',
    tab: 'map',
    action: { type: 'tactical', districtId: 'bayanzurkh' },
    ms: 24000,
    titleMn: '3D тактик симуляц',
    titleEn: '3D tactical simulation',
    bodyMn: 'Бодит барилгууд дээр, бодит салхиар гал хэрхэн тархахыг СИМУЛЯЦ хийнэ: утааны чиглэл, ангиас ирэх зам. Сургалт — бодит дуудлага биш.',
    bodyEn: 'SIMULATES fire spread on real buildings with the real wind: smoke direction, route from the station. Training — not a live incident.',
  },
  {
    kind: 'slide',
    tab: 'map',
    action: { type: 'exit' },
    ms: 13000,
    eyebrowMn: '03 · Машин сургалт',
    eyebrowEn: '03 · Machine learning',
    titleMn: 'Шударга ML: батлагдаагүй бол түгжээтэй.',
    titleEn: 'Honest ML: locked until proven.',
    bodyMn: 'Бодит дуудлагын өгөгдлөөр 3 шалгалтыг давахаас өмнө гал гарах магадлал (%) харуулахгүй. ML лаборатори зөвхөн ДЕМО өгөгдөл дээр сурдаг.',
    bodyEn: 'No ignition probability (%) is shown until a model passes 3 checks on real call data. The ML lab trains on DEMO data only.',
    stats: [
      { n: 0.65, suffix: '', mn: 'ROC-AUC ≥ (ялгах чадвар)', en: 'ROC-AUC ≥ (discrimination)', badge: 'MODELLED' },
      { n: 0.12, mn: 'ECE ≤ (калибровк)', en: 'ECE ≤ (calibration)', badge: 'MODELLED' },
      { n: 0, mn: 'бодит дуудлагын мөр одоогоор', en: 'real call rows today', badge: 'REAL', live: 'realIncidents' },
    ],
  },
  {
    kind: 'slide',
    tab: 'map',
    ms: 12000,
    eyebrowMn: '04 · Хэн ашиглах вэ',
    eyebrowEn: '04 · Who uses it',
    titleMn: 'Иргэн ба гал команд.',
    titleEn: 'Citizens and fire command.',
    bodyMn: 'Нэг газрын зураг — хоёр өөр хэрэгцээ.',
    bodyEn: 'One map — two different needs.',
    columns: [
      {
        titleMn: 'Иргэн',
        titleEn: 'Citizen',
        itemsMn: ['Байршлаар хороогоо олно', 'Яагаад эрсдэлтэйг ойлгоно', 'Өнөөдөр юу хийхээ мэднэ'],
        itemsEn: ['Finds their khoroo by location', 'Understands why it is risky', 'Knows what to do today'],
      },
      {
        titleMn: 'Гал команд',
        titleEn: 'Fire command',
        itemsMn: ['Хамгийн эрсдэлтэй хороод', '48 цагийн урьдчилгаа', '3D сургалтын сценари'],
        itemsEn: ['Highest-risk khoroos', '48-hour outlook', '3D training scenarios'],
      },
    ],
  },
  {
    kind: 'slide',
    tab: 'landing',
    ms: 10000,
    eyebrowMn: 'Эцэст нь',
    eyebrowEn: 'Finally',
    titleMn: 'Гал гарвал — шууд залга.',
    titleEn: 'In a fire — call right away.',
    bodyMn: 'FIREWATCH дуудлага хүлээж авахгүй. Урьдчилан сэргийлэх, бэлтгэхэд туслана.',
    bodyEn: 'FIREWATCH does not take emergency calls. It helps prevention and preparedness.',
    emergency: true,
  },
];

export const TOUR_TOTAL_MS = TOUR_STEPS.reduce((s, x) => s + x.ms, 0);

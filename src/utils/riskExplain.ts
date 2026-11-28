/**
 * Plain-language explanation of a khoroo score ("why is my area risky?").
 *
 * Decomposes the score with the SAME weights as computeSynthesizedKhorooScore
 * so the bars add up to what the model actually does, then writes one short
 * Mongolian/English sentence per driver. Weather is a separate, live term.
 */
import type { DistrictWeatherSnapshot, KhorooData } from '../types';
import { clamp, KHOROO_SYNTHESIS_ACCESS_RISK, KHOROO_SYNTHESIS_WEIGHTS } from './riskEngine.ts';

export type DriverKey = 'ger' | 'access' | 'response' | 'hydrant' | 'population' | 'weather';

export interface RiskDriver {
  key: DriverKey;
  /** Points contributed to the 0–100 score (weather can be negative). */
  points: number;
  textMn: string;
  textEn: string;
  provenance: 'REAL' | 'MODELLED' | 'DEMO';
}

const ROAD_MN: Record<KhorooData['roadAccessibility'], string> = {
  Сайн: 'сайн',
  Дунд: 'дунд зэрэг',
  Муу: 'муу',
  'Маш муу': 'маш муу',
};
const ROAD_EN: Record<KhorooData['roadAccessibility'], string> = {
  Сайн: 'good',
  Дунд: 'fair',
  Муу: 'poor',
  'Маш муу': 'very poor',
};

export function explainKhorooDrivers(
  k: KhorooData,
  weather?: Pick<DistrictWeatherSnapshot, 'fireWeatherIndex' | 'windSpeedKmh' | 'humidityPercent'> | null
): RiskDriver[] {
  const W = KHOROO_SYNTHESIS_WEIGHTS;
  const ger = W.gerShare * k.gerHouseholdPercent;
  const access = W.accessRisk * KHOROO_SYNTHESIS_ACCESS_RISK[k.roadAccessibility];
  const hydrant = W.hydrantGap * clamp(100 - k.fireHydrantCount * 8, 0, 100);
  const response = W.responseDelay * clamp((k.avgResponseTimeMin - 3) * 6.5, 0, 100);
  const pop = W.popScale * clamp(k.population / 240, 0, 100);
  const stationKm = k.nearestStationKm;

  const drivers: RiskDriver[] = [
    {
      key: 'ger',
      points: ger,
      textMn:
        k.gerHouseholdPercent >= 60
          ? `Гэр, хашаа байшин давамгайлсан (${k.gerHouseholdPercent}%) — зуух, яндан, халуун үнс гал гарах гол шалтгаан.`
          : k.gerHouseholdPercent >= 30
          ? `Гэр ба орон сууц холимог (${k.gerHouseholdPercent}% гэр) — өвөл зуух, цахилгаан халаагуур зэрэг ачаалалтай.`
          : `Ихэнх нь орон сууц (${k.gerHouseholdPercent}% гэр) — цахилгааны утас, гал тогооны гал гол эрсдэл.`,
      textEn:
        k.gerHouseholdPercent >= 60
          ? `Mostly ger/detached plots (${k.gerHouseholdPercent}%) — stoves, flues and hot ash are the main ignition sources.`
          : k.gerHouseholdPercent >= 30
          ? `Mixed ger and apartments (${k.gerHouseholdPercent}% ger) — heavy winter stove and heater load.`
          : `Mostly apartments (${k.gerHouseholdPercent}% ger) — wiring and kitchen fires dominate.`,
      provenance: k.isModelled ? 'MODELLED' : 'DEMO',
    },
    {
      key: 'response',
      points: response,
      textMn:
        stationKm !== undefined
          ? `Хамгийн ойр гал унтраах анги ~${stationKm} км (шулуун зай) — ирэх хугацаа ~${k.avgResponseTimeMin} мин (загвар).`
          : `Галын машин ирэх хугацаа ~${k.avgResponseTimeMin} мин (загвар).`,
      textEn:
        stationKm !== undefined
          ? `Nearest fire station ~${stationKm} km (straight line) — arrival ~${k.avgResponseTimeMin} min (modelled).`
          : `Fire engine arrival ~${k.avgResponseTimeMin} min (modelled).`,
      provenance: 'MODELLED',
    },
    {
      key: 'access',
      points: access,
      textMn: `Замын хүртээмж ${ROAD_MN[k.roadAccessibility]} — нарийн, шороон гудамжаар том машин нэвтрэхэд ${
        k.roadAccessibility === 'Сайн' ? 'саад бага' : 'хүндрэлтэй'
      }.`,
      textEn: `Road access is ${ROAD_EN[k.roadAccessibility]} — narrow or unpaved lanes ${
        k.roadAccessibility === 'Сайн' ? 'rarely block' : 'slow down'
      } fire engines.`,
      provenance: 'MODELLED',
    },
    {
      key: 'hydrant',
      points: hydrant,
      textMn: 'Гал усны цоргоны нээлттэй өгөгдөл байхгүй тул энэ хэсэг жишээ утгаар тооцогдсон.',
      textEn: 'No open hydrant data exists, so this part uses an illustrative value.',
      provenance: 'DEMO',
    },
    {
      key: 'population',
      points: pop,
      textMn: `Хүн ам ~${k.population.toLocaleString('mn-MN')} — олон хүн амьдардаг бол гал гарах тохиолдол ч олширно.`,
      textEn: `Population ~${k.population.toLocaleString('en-US')} — more people, more potential ignitions.`,
      provenance: k.isModelled ? 'MODELLED' : 'DEMO',
    },
  ];

  if (weather && typeof weather.fireWeatherIndex === 'number') {
    const pts = (clamp(weather.fireWeatherIndex, 5, 100) - 52) * 0.16;
    drivers.push({
      key: 'weather',
      points: pts,
      textMn:
        pts > 0.5
          ? `Өнөөдрийн цаг агаар галд таатай: салхи ${Math.round(weather.windSpeedKmh)} км/ц, чийгшил ${weather.humidityPercent}%.`
          : pts < -0.5
          ? `Өнөөдрийн цаг агаар эрсдэлийг бууруулж байна: чийгшил ${weather.humidityPercent}%, салхи ${Math.round(weather.windSpeedKmh)} км/ц.`
          : `Цаг агаар энгийн (салхи ${Math.round(weather.windSpeedKmh)} км/ц, чийгшил ${weather.humidityPercent}%).`,
      textEn:
        pts > 0.5
          ? `Today's weather favours fire: wind ${Math.round(weather.windSpeedKmh)} km/h, humidity ${weather.humidityPercent}%.`
          : pts < -0.5
          ? `Today's weather lowers risk: humidity ${weather.humidityPercent}%, wind ${Math.round(weather.windSpeedKmh)} km/h.`
          : `Weather is neutral (wind ${Math.round(weather.windSpeedKmh)} km/h, humidity ${weather.humidityPercent}%).`,
      provenance: 'REAL',
    });
  }

  return drivers
    .map((d) => ({ ...d, points: Math.round(d.points * 10) / 10 }))
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
}

export interface SafetyTip {
  mn: string;
  en: string;
}

/** 3–4 concrete actions tailored to housing type and current level. */
export function safetyTipsFor(k: Pick<KhorooData, 'gerHouseholdPercent' | 'riskScore'>, windKmh?: number): SafetyTip[] {
  const tips: SafetyTip[] = [];
  if (k.gerHouseholdPercent >= 40) {
    tips.push(
      { mn: 'Яндангийн хоолой, таазны дамжлагыг шалгаж, хөө тортогийг цэвэрлэ.', en: 'Check the flue pipe and roof pass-through; clean out soot.' },
      { mn: 'Халуун үнсийг зөвхөн таглаатай төмөр саванд, хашаанаас хол хий.', en: 'Put hot ash only in a lidded metal bin, away from fences.' }
    );
  } else {
    tips.push(
      { mn: 'Олон залгуур давхарлаж, цахилгаан халаагуур шөнөжин бүү асаа.', en: "Don't daisy-chain power strips or leave heaters on overnight." },
      { mn: 'Шатны хонгил, гарцыг чөлөөтэй байлга — утаанд гарц хамгийн чухал.', en: 'Keep stairwells and exits clear — escape routes save lives.' }
    );
  }
  if (windKmh !== undefined && windKmh >= 25) {
    tips.push({ mn: `Салхи хүчтэй (${Math.round(windKmh)} км/ц): гадаа гал түлэх, хог шатаахыг хорь.`, en: `Strong wind (${Math.round(windKmh)} km/h): no outdoor burning today.` });
  }
  tips.push({ mn: 'Утаа мэдрэгч суулгаж, сар бүр товчийг нь дарж шалга.', en: 'Install a smoke alarm and test it monthly.' });
  if (k.riskScore >= 75) {
    tips.push({ mn: 'Гэр бүлээрээ гарах замаа төлөвлөж, гал унтраагуур бэлэн байлга.', en: 'Plan your family escape route and keep an extinguisher ready.' });
  }
  return tips.slice(0, 4);
}

import React from 'react';
import { Brain, Database, Map as MapIcon, ShieldCheck, Sliders } from 'lucide-react';

const STEPS = [
  {
    icon: Database,
    mn: 'Өгөгдөл',
    en: 'Data',
    subMn: 'OSM барилга, хил, анги · Open-Meteo цаг агаар · ОБЕГ CSV (бодит болвол)',
    subEn: 'OSM buildings, borders, stations · Open-Meteo weather · NEMA CSV (when real)',
    badge: 'REAL',
  },
  {
    icon: Sliders,
    mn: 'Шинж чанар',
    en: 'Features',
    subMn: 'Гэрийн хувь, ангиас зай, замын хүртээмж, салхи, чийгшил, VPD, улирал',
    subEn: 'Ger share, station distance, road access, wind, humidity, VPD, season',
    badge: 'MODELLED',
  },
  {
    icon: Brain,
    mn: 'Загвар',
    en: 'Model',
    subMn: 'Ил тод индекс + ML (зөвхөн бодит өгөгдлөөр шалгалт давбал)',
    subEn: 'Transparent index + ML (only if it passes gates on real data)',
    badge: 'MODELLED',
  },
  {
    icon: MapIcon,
    mn: 'Эрсдэлийн зураг',
    en: 'Risk map',
    subMn: '204 хороо · 48 цагийн урьдчилгаа · 3D сценари',
    subEn: '204 khoroos · 48 h outlook · 3D scenarios',
    badge: 'MODELLED',
  },
  {
    icon: ShieldCheck,
    mn: 'Арга хэмжээ',
    en: 'Action',
    subMn: 'Иргэн: юу хийх · Гал команд: хаана анхаарах · 101 / 105',
    subEn: 'Citizen: what to do · Fire command: where to focus · 101 / 105',
    badge: 'REAL',
  },
] as const;

/** Animated data → features → model → map → action pipeline (transform/opacity only). */
export const PipelineDiagram: React.FC<{ isMn: boolean }> = ({ isMn }) => (
  <ol className="fw-pipeline grid gap-3 md:grid-cols-5" aria-label={isMn ? 'Өгөгдлөөс арга хэмжээ хүртэлх урсгал' : 'From data to action'}>
    {STEPS.map((s, i) => {
      const Icon = s.icon;
      return (
        <li key={s.en} className="fw-pipeline-step relative fw-card p-4 flex md:flex-col gap-3" style={{ animationDelay: `${i * 140}ms` }}>
          <span className="fw-pipeline-icon w-11 h-11 rounded-xl grid place-items-center shrink-0 text-white" aria-hidden="true">
            <Icon className="w-5 h-5" />
          </span>
          <span className="min-w-0">
            <span className="fw-num text-[11px] fw-muted">0{i + 1}</span>
            <span className="block font-bold fw-text">{isMn ? s.mn : s.en}</span>
            <span className="block text-sm fw-text-2 leading-snug mt-0.5">{isMn ? s.subMn : s.subEn}</span>
          </span>
          {i < STEPS.length - 1 && <span className="fw-pipeline-flow hidden md:block" aria-hidden="true" />}
        </li>
      );
    })}
  </ol>
);

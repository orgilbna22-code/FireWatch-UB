import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN } from '../mapTheme';
import type { CatalogId } from '../layers/catalog';
import type { RiskLevel } from '../../../types';
import { RiskScaleBar } from '../../common/RiskScaleBar';

interface Props {
  isMn: boolean;
  visible: Partial<Record<CatalogId, boolean>>;
}

const LEVELS: Array<{ level: RiskLevel; range: string }> = [
  { level: 'low', range: '0–34' },
  { level: 'moderate', range: '35–54' },
  { level: 'high', range: '55–74' },
  { level: 'very_high', range: '75–100' },
];

export const MapLegend: React.FC<Props> = ({ isMn, visible }) => {
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 768);
  return (
    <section className="fw-panel px-3 py-2 text-xs w-[min(84vw,260px)]" aria-label={isMn ? 'Тайлбар' : 'Legend'}>
      <button
        type="button"
        className="fw-hit w-full flex items-center justify-between gap-2 fw-eyebrow !text-[var(--fw-text-2)]"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {isMn ? 'Тайлбар · Эрсдэлийн индекс' : 'Legend · Risk index'}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          <RiskScaleBar isMn={isMn} compact />
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
            {LEVELS.map(({ level, range }) => (
              <li key={level} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] shrink-0" style={{ background: RISK_COLORS[level] }} aria-hidden="true" />
                <span className="fw-text font-semibold">{isMn ? RISK_LABEL_MN[level] : RISK_LABEL_EN[level]}</span>
                <span className="fw-muted fw-num">{range}</span>
              </li>
            ))}
          </ul>
          {visible.khoroo && (
            <p className="flex items-center gap-2 fw-text-2 leading-snug">
              <span className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fw-risk-high)]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--fw-risk-high)]" />
              </span>
              {isMn
                ? 'Цэг = OSM барилгатай ~450 м нүд. Өнгө = эрсдэл, хэмжээ = барилгын нягтрал.'
                : 'Dot = ~450 m cell with OSM buildings. Colour = risk, size = building density.'}
            </p>
          )}
          {visible.heat && (
            <div>
              <div className="fw-muted mb-0.5">{isMn ? 'Дулааны гадаргуу (нягт → эрсдэлтэй)' : 'Heat surface (dense → risky)'}</div>
              <div
                className="h-2 rounded-full"
                style={{ background: `linear-gradient(90deg, rgba(242,177,15,0.3), ${RISK_COLORS.moderate}, ${RISK_COLORS.high}, ${RISK_COLORS.very_high})` }}
              />
            </div>
          )}
          {visible.ger && (
            <div>
              <div className="fw-muted mb-0.5">{isMn ? 'Гэрийн тоо / нүд (OSM)' : 'Gers per cell (OSM)'}</div>
              <div className="h-2 rounded-full" style={{ background: 'linear-gradient(90deg,#fde7a6,#f7a541,#d9541a,#7c1d0c)' }} />
              <div className="flex justify-between fw-num fw-muted text-[10px]">
                <span>3</span>
                <span>30</span>
                <span>90</span>
                <span>200+</span>
              </div>
            </div>
          )}
          <ul className="space-y-1">
            {visible.stations && (
              <li className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-[4px] bg-[#C3123A] border border-white" aria-hidden="true" />
                {isMn ? 'Гал унтраах анги (OSM)' : 'Fire station (OSM)'}
              </li>
            )}
            {visible.unpaved && (
              <li className="flex items-center gap-2">
                <span className="w-5 border-t-2 border-dashed border-[#ff8a3d]" aria-hidden="true" />
                {isMn ? 'Шороон зам' : 'Unpaved road'}
              </li>
            )}
            {visible.hospitals && (
              <li className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-[4px] bg-white border border-[#1d4ed8] text-[#1d4ed8] text-[10px] leading-3 text-center font-bold" aria-hidden="true">
                  +
                </span>
                {isMn ? 'Эмнэлэг' : 'Hospital'}
              </li>
            )}
            {visible.wind && (
              <li className="flex items-center gap-2">
                <span className="text-[#7dd3fc]" aria-hidden="true">➤</span>
                {isMn ? 'Салхины чиглэл (хаашаа үлээж буй)' : 'Wind (blowing towards)'}
              </li>
            )}
          </ul>
          <p className="text-[10.5px] fw-muted leading-snug">
            {isMn
              ? 'Хорооны хил ойролцоо. Онооны тайлбар: хорооны самбарыг нээнэ үү.'
              : 'Khoroo cells are approximate. Open a khoroo to see why it scores high.'}
          </p>
        </div>
      )}
    </section>
  );
};

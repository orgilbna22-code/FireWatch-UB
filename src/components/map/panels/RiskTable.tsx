import React, { useMemo, useState } from 'react';
import { ArrowDownUp, X } from 'lucide-react';
import type { DistrictData, KhorooData } from '../../../types';
import { RISK_COLORS, RISK_LABEL_EN, RISK_LABEL_MN } from '../mapTheme';
import { riskLevelFromScore } from '../../../utils/riskEngine';

interface Props {
  isMn: boolean;
  districts: DistrictData[];
  khoroos: KhorooData[];
  scoreOverride?: Map<string, number>;
  onSelect: (k: KhorooData) => void;
  onClose: () => void;
}

type SortKey = 'score' | 'district' | 'ger' | 'eta';

/**
 * Accessible table alternative to the map (WCAG 1.1.1 / 1.3.1): every value
 * shown as colour on the map is available here as text, sortable by keyboard.
 */
export const RiskTable: React.FC<Props> = ({ isMn, districts, khoroos, scoreOverride, onSelect, onClose }) => {
  const [sort, setSort] = useState<SortKey>('score');
  const [desc, setDesc] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const dName = useMemo(() => new Map(districts.map((d) => [d.id, isMn ? d.nameMn : d.nameEn])), [districts, isMn]);

  const rows = useMemo(() => {
    const list = khoroos
      .filter((k) => filter === 'all' || k.districtId === filter)
      .map((k) => ({ k, score: scoreOverride?.get(k.id) ?? k.riskScore }));
    const val = (r: (typeof list)[number]) =>
      sort === 'score' ? r.score : sort === 'ger' ? r.k.gerHouseholdPercent : sort === 'eta' ? r.k.avgResponseTimeMin : 0;
    list.sort((a, b) => {
      if (sort === 'district') {
        const c = (dName.get(a.k.districtId) ?? '').localeCompare(dName.get(b.k.districtId) ?? '') || a.k.khorooNumber - b.k.khorooNumber;
        return desc ? -c : c;
      }
      return desc ? val(b) - val(a) : val(a) - val(b);
    });
    return list;
  }, [khoroos, filter, scoreOverride, sort, desc, dName]);

  const head = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort === key ? (desc ? 'descending' : 'ascending') : 'none'} className="px-2 py-2 text-left">
      <button
        type="button"
        className="inline-flex items-center gap-1 font-semibold fw-text-2 hover:text-[var(--fw-text)]"
        onClick={() => {
          if (sort === key) setDesc((d) => !d);
          else {
            setSort(key);
            setDesc(key !== 'district');
          }
        }}
      >
        {label}
        <ArrowDownUp className="w-3 h-3" aria-hidden="true" />
      </button>
    </th>
  );

  return (
    <section
      className="fw-panel fw-panel-solid flex flex-col w-[min(96vw,640px)] max-h-[min(78vh,720px)] fw-sheet-in"
      aria-label={isMn ? 'Хорооны эрсдэлийн хүснэгт' : 'Khoroo risk table'}
    >
      <header className="flex items-center gap-2 px-4 py-3 border-b border-[var(--fw-border)]">
        <h2 className="text-sm font-bold fw-text flex-1">
          {isMn ? `Хорооны эрсдэл · ${rows.length} мөр` : `Khoroo risk · ${rows.length} rows`}
        </h2>
        <label className="text-xs fw-muted flex items-center gap-1.5">
          {isMn ? 'Дүүрэг' : 'District'}
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-[var(--fw-surface-2)] fw-text rounded-md px-2 py-1 text-xs border border-[var(--fw-border)]"
          >
            <option value="all">{isMn ? 'Бүгд' : 'All'}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {isMn ? d.nameMn : d.nameEn}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="fw-btn fw-icon-btn !w-8 !h-8 !min-h-8" onClick={onClose} aria-label={isMn ? 'Хаах' : 'Close'}>
          <X className="w-4 h-4" />
        </button>
      </header>
      <div className="overflow-auto">
        <table className="w-full text-sm">
          <caption className="fw-sr-only">
            {isMn
              ? 'Хороо бүрийн загварчилсан эрсдэлийн индекс, түвшин, гэр хорооллын хувь, ирэх хугацаа'
              : 'Modelled risk index, level, ger share and response time for each khoroo'}
          </caption>
          <thead className="sticky top-0 bg-[var(--fw-glass-strong)] text-xs">
            <tr>
              {head('district', isMn ? 'Хороо' : 'Khoroo')}
              {head('score', isMn ? 'Оноо' : 'Score')}
              <th scope="col" className="px-2 py-2 text-left font-semibold fw-text-2">
                {isMn ? 'Түвшин' : 'Level'}
              </th>
              {head('ger', isMn ? 'Гэр %' : 'Ger %')}
              {head('eta', isMn ? 'Ирэх (мин)' : 'ETA (min)')}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ k, score }) => {
              const lvl = riskLevelFromScore(score);
              return (
                <tr key={k.id} className="border-t border-[var(--fw-border)] hover:bg-[var(--fw-surface-2)]">
                  <th scope="row" className="px-2 py-1.5 text-left font-normal">
                    <button type="button" className="text-left hover:underline fw-text" onClick={() => onSelect(k)}>
                      {dName.get(k.districtId)} · {isMn ? `${k.khorooNumber}-р` : `#${k.khorooNumber}`}
                    </button>
                  </th>
                  <td className="px-2 py-1.5 fw-num font-bold fw-text">{score}</td>
                  <td className="px-2 py-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: RISK_COLORS[lvl] }} aria-hidden="true" />
                      {isMn ? RISK_LABEL_MN[lvl] : RISK_LABEL_EN[lvl]}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 fw-num fw-text-2">{k.gerHouseholdPercent}</td>
                  <td className="px-2 py-1.5 fw-num fw-text-2">{k.avgResponseTimeMin}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-2 text-[11px] fw-muted border-t border-[var(--fw-border)]">
        {isMn ? 'Бүх оноо загварчилсан (албан ёсны биш). Ирэх хугацаа — загвар.' : 'All scores are modelled (not official). ETA is modelled.'}
      </p>
    </section>
  );
};

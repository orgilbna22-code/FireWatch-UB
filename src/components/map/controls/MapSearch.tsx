import React, { useId, useMemo, useRef, useState } from 'react';
import { MapPin, Search, Building2, X } from 'lucide-react';
import type { DistrictData, KhorooData } from '../../../types';
import { RISK_COLORS } from '../mapTheme';
import { riskLevelFromScore } from '../../../utils/riskEngine';

export type SearchHit =
  | { type: 'district'; id: string; label: string; sub: string; score: number }
  | { type: 'khoroo'; id: string; label: string; sub: string; score: number };

/**
 * Lenient Mongolian Cyrillic normalisation so that people who type without
 * the special letters still find places ("Баянзурх" → "Баянзүрх").
 */
export function normalizeMn(s: string): string {
  return s
    .toLowerCase()
    .replace(/ү/g, 'у')
    .replace(/ө/g, 'о')
    .replace(/ё/g, 'е')
    .replace(/[-–—_.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchPlaces(
  query: string,
  districts: DistrictData[],
  khoroos: KhorooData[],
  isMn: boolean,
  limit = 8
): SearchHit[] {
  const q = normalizeMn(query);
  if (!q) return [];
  const num = /^\d{1,2}$/.test(q) ? Number(q) : null;
  const distById = new Map(districts.map((d) => [d.id, d]));
  const hits: Array<SearchHit & { rank: number }> = [];

  for (const d of districts) {
    const hay = normalizeMn(`${d.nameMn} ${d.nameEn}`);
    const idx = hay.indexOf(q);
    if (idx >= 0) {
      hits.push({
        type: 'district',
        id: d.id,
        label: isMn ? `${d.nameMn} дүүрэг` : `${d.nameEn} District`,
        sub: isMn ? `${d.khoroosCount} хороо` : `${d.khoroosCount} khoroos`,
        score: d.riskScore,
        rank: idx === 0 ? 0 : 1,
      });
    }
  }
  for (const k of khoroos) {
    const d = distById.get(k.districtId);
    const dn = d ? (isMn ? d.nameMn : d.nameEn) : '';
    const hay = normalizeMn(`${k.nameMn} ${k.nameEn} ${dn} ${k.landmarksMn.join(' ')} ${k.landmarksEn.join(' ')}`);
    const numberMatch = num !== null && k.khorooNumber === num;
    // "баянзүрх 5" style queries: district words + khoroo number
    const parts = q.split(' ');
    const lastNum = /^\d{1,2}$/.test(parts[parts.length - 1]) ? Number(parts[parts.length - 1]) : null;
    const distWords = lastNum !== null ? parts.slice(0, -1).join(' ') : '';
    const comboMatch =
      lastNum !== null && distWords.length > 1 && k.khorooNumber === lastNum && normalizeMn(dn).includes(distWords);
    const idx = hay.indexOf(q);
    if (numberMatch || comboMatch || idx >= 0) {
      hits.push({
        type: 'khoroo',
        id: k.id,
        label: isMn ? `${dn} · ${k.khorooNumber}-р хороо` : `${dn} · Khoroo ${k.khorooNumber}`,
        sub: (isMn ? k.landmarksMn[0] : k.landmarksEn[0]) ?? '',
        score: k.riskScore,
        rank: comboMatch ? -1 : numberMatch ? 2 : idx === 0 ? 1 : 3,
      });
    }
  }
  return hits
    .sort((a, b) => a.rank - b.rank || b.score - a.score)
    .slice(0, limit)
    .map(({ rank: _r, ...h }) => h);
}

interface Props {
  isMn: boolean;
  districts: DistrictData[];
  khoroos: KhorooData[];
  onPick: (hit: SearchHit) => void;
}

/** WAI-ARIA 1.2 combobox with listbox popup and keyboard navigation. */
export const MapSearch: React.FC<Props> = ({ isMn, districts, khoroos, onPick }) => {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const hits = useMemo(() => searchPlaces(q, districts, khoroos, isMn), [q, districts, khoroos, isMn]);

  const pick = (h: SearchHit) => {
    onPick(h);
    setQ('');
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 fw-muted pointer-events-none" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hits[active] ? `${listId}-${active}` : undefined}
        aria-label={isMn ? 'Дүүрэг, хороо, газар хайх' : 'Search district, khoroo or place'}
        placeholder={isMn ? 'Хороо, дүүрэг хайх… (ж: Баянзүрх 5)' : 'Search khoroo or district… (e.g. Bayanzurkh 5)'}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(hits.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && hits[active]) {
            e.preventDefault();
            pick(hits[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className="w-full h-10 pl-9 pr-8 rounded-[10px] text-sm fw-text bg-[var(--fw-surface-2)] border border-transparent focus:border-[var(--fw-accent)] focus:bg-[var(--fw-surface)] outline-none transition-colors placeholder:text-[var(--fw-muted)]"
      />
      {q && (
        <button
          type="button"
          onClick={() => {
            setQ('');
            inputRef.current?.focus();
          }}
          aria-label={isMn ? 'Хайлтыг цэвэрлэх' : 'Clear search'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 grid place-items-center rounded-lg fw-muted hover:bg-[var(--fw-surface-3)]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {open && q && (
        <ul
          id={listId}
          role="listbox"
          aria-label={isMn ? 'Хайлтын үр дүн' : 'Search results'}
          className="absolute left-0 right-0 top-full mt-2 fw-panel fw-panel-solid p-1 max-h-80 overflow-y-auto z-30 fw-sheet-in"
        >
          {hits.length === 0 && (
            <li className="px-3 py-3 text-sm fw-muted" role="option" aria-selected="false" aria-disabled="true">
              {isMn ? 'Олдсонгүй. Дүүргийн нэр эсвэл хорооны дугаар бичнэ үү.' : 'No match. Try a district name or khoroo number.'}
            </li>
          )}
          {hits.map((h, i) => {
            const level = riskLevelFromScore(h.score);
            return (
              <li
                key={`${h.type}-${h.id}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
                onMouseEnter={() => setActive(i)}
                className={`flex items-center gap-3 px-2.5 py-2 rounded-lg cursor-pointer ${
                  i === active ? 'bg-[var(--fw-surface-2)]' : ''
                }`}
              >
                <span className="w-8 h-8 grid place-items-center rounded-lg bg-[var(--fw-surface-3)] shrink-0" aria-hidden="true">
                  {h.type === 'district' ? <Building2 className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold fw-text truncate">{h.label}</span>
                  {h.sub && <span className="block text-xs fw-muted truncate">{h.sub}</span>}
                </span>
                <span
                  className="fw-num text-xs font-bold px-2 py-0.5 rounded-md text-white shrink-0"
                  style={{ background: RISK_COLORS[level] }}
                >
                  {h.score}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

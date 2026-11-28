import React, { useEffect, useRef, useState } from 'react';
import { FlaskConical, Loader2, Lock } from 'lucide-react';
import type { SandboxResult } from '../../utils/mlDemoSandbox';
import { useFireRiskState } from '../../hooks/useFireRiskState';

interface Props {
  isMn: boolean;
}

const fmt = (v: number | undefined, d = 3) => (v === undefined || Number.isNaN(v) ? '—' : v.toFixed(d));

/** Reliability diagram: predicted vs observed per probability bin (perfect = diagonal). */
const Reliability: React.FC<{ bins: SandboxResult['artifact']['metrics']['calibrationBins']; isMn: boolean }> = ({ bins, isMn }) => (
  <figure>
    <svg viewBox="0 0 120 120" className="w-full max-w-[220px]" role="img" aria-label={isMn ? 'Калибровкийн диаграм' : 'Reliability diagram'}>
      <rect x="10" y="10" width="100" height="100" fill="none" stroke="var(--fw-border-strong)" />
      <line x1="10" y1="110" x2="110" y2="10" stroke="var(--fw-muted)" strokeDasharray="3 3" />
      {bins
        .filter((b) => b.count > 0)
        .map((b) => (
          <circle
            key={b.binIndex}
            cx={10 + b.meanPredicted * 100}
            cy={110 - b.observedRate * 100}
            r={Math.min(7, 2 + Math.sqrt(b.count) / 6)}
            fill="var(--fw-accent)"
            opacity="0.85"
          />
        ))}
      <text x="60" y="119" textAnchor="middle" fontSize="6" fill="var(--fw-muted)">
        {isMn ? 'Таамагласан магадлал' : 'Predicted probability'}
      </text>
      <text x="4" y="60" textAnchor="middle" fontSize="6" fill="var(--fw-muted)" transform="rotate(-90 4 60)">
        {isMn ? 'Бодит давтамж' : 'Observed rate'}
      </text>
    </svg>
    <figcaption className="text-xs fw-muted mt-1">
      {isMn ? 'Цэг диагональ дээр байвал магадлал "үнэн" (калибровктой).' : 'Points on the diagonal = honest (calibrated) probabilities.'}
    </figcaption>
  </figure>
);

export const MlLab: React.FC<Props> = ({ isMn }) => {
  const fire = useFireRiskState();
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [res, setRes] = useState<(SandboxResult & { ms: number }) | null>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const run = () => {
    workerRef.current?.terminate();
    const w = new Worker(new URL('../../workers/mlSandbox.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    setState('running');
    w.onmessage = (e: MessageEvent<{ ok: boolean; result?: SandboxResult; ms?: number }>) => {
      if (e.data.ok && e.data.result) {
        setRes({ ...e.data.result, ms: e.data.ms ?? 0 });
        setState('done');
      } else setState('error');
      w.terminate();
      workerRef.current = null;
    };
    w.onerror = () => setState('error');
    w.postMessage({ seed: 20261127 });
  };

  const real = fire.mlStatus;
  const m = res?.artifact.metrics;

  return (
    <div className="space-y-6">
      {/* REAL status */}
      <section className="fw-card p-5" aria-labelledby="real-ml-h">
        <div className="flex items-center gap-2 flex-wrap">
          <Lock className="w-4 h-4 text-[var(--fw-demo)]" aria-hidden="true" />
          <h3 id="real-ml-h" className="font-bold fw-text">
            {isMn ? 'Бодит ML загварын төлөв' : 'Real ML model status'}
          </h3>
          <span className="fw-badge fw-badge--real">{isMn ? 'БОДИТ ТӨЛӨВ' : 'REAL STATUS'}</span>
        </div>
        <p className="text-sm fw-text-2 mt-2 leading-relaxed">
          {real.realIncidentCount > 0
            ? isMn
              ? `Баталгаажсан бодит дуудлага: ${real.realIncidentCount}. Загварын төлөв: ${real.latestModel?.status ?? 'сургаагүй'}.`
              : `Verified real incidents: ${real.realIncidentCount}. Model status: ${real.latestModel?.status ?? 'not trained'}.`
            : isMn
            ? 'Одоогоор баталгаажсан бодит дуудлагын өгөгдөл байхгүй (0 мөр). Тиймээс магадлал (%) ТҮГЖЭЭТЭЙ, газрын зураг зөвхөн ил тод индекс харуулна. ОБЕГ-ын CSV импортлогдож, загвар AUC ≥ 0.65, Brier < суурь, ECE ≤ 0.12 шалгалтыг давсан үед л нээгдэнэ.'
            : 'No verified real incident data yet (0 rows). Probabilities stay LOCKED and the map shows the transparent index only. They unlock only after NEMA CSV import and the model passes AUC ≥ 0.65, Brier < baseline and ECE ≤ 0.12.'}
        </p>
        {real.latestModel && real.latestModel.gateReasonsMn.length > 0 && (
          <ul className="mt-2 text-xs fw-muted list-disc pl-5">
            {(isMn ? real.latestModel.gateReasonsMn : real.latestModel.gateReasonsEn).map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
      </section>

      {/* DEMO sandbox */}
      <section className="fw-card p-5" aria-labelledby="lab-h">
        <div className="flex items-center gap-2 flex-wrap">
          <FlaskConical className="w-4 h-4 text-[var(--fw-accent)]" aria-hidden="true" />
          <h3 id="lab-h" className="font-bold fw-text">
            {isMn ? 'ML лаборатори: демо өгөгдөл дээр сургаж үзэх' : 'ML lab: train on demo data'}
          </h3>
          <span className="fw-badge fw-badge--demo">{isMn ? 'ДЕМО ӨГӨГДӨЛ' : 'DEMO DATA'}</span>
        </div>
        <p className="text-sm fw-text-2 mt-2 leading-relaxed">
          {isMn
            ? 'Бид "нууц дүрэм"-ээр (гэрийн хувь↑, халаалтын улирал↑, хуурай агаар↑, салхи↑) 3 жилийн ЗОХИОМОЛ гал үүсгэж, жинхэнэ сургалтын шугамаар (цаг хугацааны хуваалт, калибровк, орон зай-цаг хугацааны cross-validation) загвар сургана. Зорилго: загвар дүрмийг "олж чадаж байна уу" гэдгийг харуулах. Энэ үр дүн Улаанбаатарын бодит галын тухай юу ч хэлэхгүй.'
            : 'We synthesize 3 years of FAKE fires from a hidden rule (ger share↑, heating season↑, dry air↑, wind↑) and train with the real pipeline (time split, calibration, spatial-temporal cross-validation). The goal is to show the pipeline can recover a known signal. It says nothing about real fires in Ulaanbaatar.'}
        </p>
        <button type="button" className="fw-btn fw-btn--primary mt-3" onClick={run} disabled={state === 'running'}>
          {state === 'running' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <FlaskConical className="w-4 h-4" aria-hidden="true" />}
          {state === 'running'
            ? isMn
              ? 'Web Worker дээр сургаж байна…'
              : 'Training in a Web Worker…'
            : isMn
            ? 'Сургалт эхлүүлэх'
            : 'Run training'}
        </button>
        {state === 'error' && <p className="text-sm text-[var(--fw-demo)] mt-2">{isMn ? 'Сургалт амжилтгүй боллоо.' : 'Training failed.'}</p>}

        {res && m && (
          <div className="mt-5 space-y-5 fw-sheet-in" aria-live="polite">
            <p className="text-xs fw-muted fw-num">
              {isMn
                ? `${res.incidentCount} зохиомол гал · ${res.khorooMonths} хороо-сар · ${res.months[0]} – ${res.months[res.months.length - 1]} · ${res.ms} мс`
                : `${res.incidentCount} synthetic fires · ${res.khorooMonths} khoroo-months · ${res.months[0]} – ${res.months[res.months.length - 1]} · ${res.ms} ms`}
            </p>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['ROC-AUC', fmt(m.rocAuc), isMn ? '0.5 = таамаг, 1 = төгс' : '0.5 = chance, 1 = perfect'],
                ['PR-AUC', fmt(m.prAuc), isMn ? `суурь ≈ ${(m.baseRatePct / 100).toFixed(2)}` : `baseline ≈ ${(m.baseRatePct / 100).toFixed(2)}`],
                ['Brier', fmt(m.brierScore), isMn ? `суурь ${fmt(m.baselineBrierScore)}` : `baseline ${fmt(m.baselineBrierScore)}`],
                ['ECE', fmt(m.ece), isMn ? '≤ 0.12 шаардлагатай' : '≤ 0.12 required'],
              ].map(([k, v, hint]) => (
                <div key={k} className="fw-card-2 p-3">
                  <dt className="text-xs fw-muted">{k}</dt>
                  <dd className="fw-num text-xl font-bold fw-text">{v}</dd>
                  <dd className="text-[11px] fw-muted">{hint}</dd>
                </div>
              ))}
            </dl>

            {m.crossValidation && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="text-left fw-eyebrow mb-1">{isMn ? 'Cross-validation (дундаж ± хазайлт)' : 'Cross-validation (mean ± sd)'}</caption>
                  <thead>
                    <tr className="text-left text-xs fw-muted">
                      <th className="py-1 pr-3">{isMn ? 'Төрөл' : 'Scheme'}</th>
                      <th className="py-1 pr-3">{isMn ? 'Фолд' : 'Folds'}</th>
                      <th className="py-1 pr-3">ROC-AUC</th>
                      <th className="py-1 pr-3">PR-AUC</th>
                      <th className="py-1">Brier</th>
                    </tr>
                  </thead>
                  <tbody className="fw-num">
                    {(
                      [
                        [isMn ? 'Цаг хугацааны (rolling origin)' : 'Temporal (rolling origin)', m.crossValidation.temporal],
                        [isMn ? 'Орон зайн (нэг дүүргийг нуух)' : 'Spatial (leave-one-district-out)', m.crossValidation.spatial],
                      ] as const
                    ).map(([name, cv]) => (
                      <tr key={name} className="border-t border-[var(--fw-border)]">
                        <th scope="row" className="py-1.5 pr-3 text-left font-normal fw-text-2" style={{ fontFamily: 'var(--font-sans)' }}>
                          {name}
                        </th>
                        <td className="py-1.5 pr-3">{cv.folds}</td>
                        <td className="py-1.5 pr-3">
                          {fmt(cv.rocAuc.mean)} ± {fmt(cv.rocAuc.sd)}
                        </td>
                        <td className="py-1.5 pr-3">
                          {fmt(cv.prAuc.mean)} ± {fmt(cv.prAuc.sd)}
                        </td>
                        <td className="py-1.5">
                          {fmt(cv.brier.mean)} ± {fmt(cv.brier.sd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid md:grid-cols-[220px_1fr] gap-6 items-start">
              <Reliability bins={m.calibrationBins} isMn={isMn} />
              <div>
                <h4 className="fw-eyebrow mb-2">{isMn ? 'Загвар юуг чухал гэж сурсан бэ?' : 'What did the model learn?'}</h4>
                <ul className="space-y-1.5">
                  {m.featureImportances.slice(0, 7).map((f) => {
                    const max = Math.max(...m.featureImportances.map((x) => x.absWeight), 0.001);
                    return (
                      <li key={f.feature} className="text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="fw-text-2">{isMn ? f.labelMn : f.labelEn}</span>
                          <span className="fw-num text-xs fw-text">{f.weight > 0 ? '+' : ''}{f.weight.toFixed(2)}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--fw-surface-3)] mt-0.5 overflow-hidden" aria-hidden="true">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${(f.absWeight / max) * 100}%`, background: f.weight >= 0 ? 'var(--fw-risk-high)' : 'var(--fw-risk-low)' }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs fw-muted mt-2 leading-relaxed">
                  {isMn
                    ? 'Улбар шар = эрсдэл нэмэгдүүлдэг, ногоон = бууруулдаг. Агаарын темп сөрөг жинтэй гарсан нь "хүйтэн үед халаалт ихсэж гал гардаг" нууц дүрмийг загвар олж мэдсэнийг харуулна.'
                    : 'Orange raises risk, green lowers it. A negative weight on temperature shows the model discovered the hidden "cold → heating → fires" rule.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

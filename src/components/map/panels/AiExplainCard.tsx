import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { DistrictData, KhorooData, Language } from '../../../types';
import { apiAvailability, safeFetchJson, useApiAvailability } from '../../../utils/apiClient';

interface AiExplanationPayload {
  summary: string;
  verifiedFactors: string[];
  weatherInfluence: string;
  dataLimitations: string;
  actionableSteps: string[];
  generatedAtIso: string;
  weatherTimestamp: string | null;
  weatherIsLive: boolean;
}

interface Props {
  language: Language;
  district: DistrictData;
  khoroo: KhorooData | null;
}

/** Grounded AI explanation (server-side Gemini; key never reaches the client). */
export const AiExplainCard: React.FC<Props> = ({ language, district, khoroo }) => {
  const isMn = language === 'mn';
  const api = useApiAvailability(language);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AiExplanationPayload | null>(null);
  const key = khoroo?.id ?? district.id;

  useEffect(() => {
    setData(null);
    setError(null);
    setLoading(false);
  }, [key, language]);

  const run = async () => {
    setLoading(true);
    setError(null);
    const payload = khoroo
      ? {
          language,
          areaType: 'khoroo',
          areaId: khoroo.id,
          areaName: isMn ? khoroo.nameMn : khoroo.nameEn,
          districtName: isMn ? district.nameMn : district.nameEn,
          riskScore: khoroo.riskScore,
          riskLevel: khoroo.riskLevel,
          isModelled: Boolean(khoroo.isModelled),
          metrics: {
            population: khoroo.population,
            households: khoroo.households,
            gerHouseholdPercent: khoroo.gerHouseholdPercent,
            avgResponseTimeMin: khoroo.avgResponseTimeMin,
            fireHydrantCount: khoroo.fireHydrantCount,
            roadAccessibility: khoroo.roadAccessibility,
            historicalIncidents2024_2026: khoroo.historicalIncidents2024_2026,
          },
        }
      : {
          language,
          areaType: 'district',
          areaId: district.id,
          areaName: isMn ? district.nameMn : district.nameEn,
          riskScore: district.riskScore,
          riskLevel: district.riskLevel,
          isModelled: false,
          metrics: {
            population: district.population,
            areaKm2: district.areaKm2,
            gerHouseholdPercent: district.gerHouseholdPercent,
            fireStationsCount: district.fireStationsCount,
            nearestStationDistKm: district.nearestStationDistKm,
            roadAccessibilityGrade: district.roadAccessibilityGrade,
            historicalIncidentsCount: district.historicalIncidentsCount,
          },
          contributions: district.contributions.map((c) => ({
            name: isMn ? c.nameMn : c.nameEn,
            weight: c.weight,
            score: c.score,
            contribution: c.contributionValue,
          })),
        };
    try {
      const result = await safeFetchJson<{ explanation?: AiExplanationPayload }>(
        '/api/ai/explain',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
        language,
        20_000
      );
      if (!result.ok) {
        if (result.isApiMissing) apiAvailability.markUnavailable(result.error);
        throw new Error(result.error);
      }
      if (!result.data.explanation) throw new Error(isMn ? 'AI тайлбар үүссэнгүй.' : 'No AI explanation returned.');
      setData(result.data.explanation);
    } catch (e) {
      setError(e instanceof Error ? e.message : isMn ? 'Сервертэй холбогдсонгүй.' : 'Server unreachable.');
    } finally {
      setLoading(false);
    }
  };

  const offline = api.status === 'unavailable';

  return (
    <div className="fw-card-2 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold fw-text">
          <Sparkles className="w-4 h-4 text-[var(--fw-accent)]" aria-hidden="true" />
          {isMn ? 'AI тайлбар' : 'AI explanation'}
        </span>
        <button type="button" onClick={run} disabled={loading || offline} className="fw-btn fw-btn--outline !min-h-8 text-xs">
          {loading ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : data ? (
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          ) : null}
          {loading ? (isMn ? 'Бэлтгэж байна…' : 'Working…') : data ? (isMn ? 'Шинэчлэх' : 'Refresh') : isMn ? 'Тайлбарлах' : 'Explain'}
        </button>
      </div>
      {offline && (
        <p className="text-xs fw-muted">
          {isMn ? 'Сервергүй (статик) горимд AI тайлбар ажиллахгүй.' : 'AI explanations need the server (not available in static mode).'}
        </p>
      )}
      {!offline && !data && !error && !loading && (
        <p className="text-xs fw-muted leading-relaxed">
          {isMn
            ? 'Зөвхөн энэ бүсийн баталгаатай тоо, хүчин зүйлийн жин, цаг агаарын ажиглалтад тулгуурласан товч тайлбар. Магадлалын тоо зохиохыг сервер хориглодог.'
            : 'Short summary grounded only in this area’s numbers, factor weights and observed weather. The server blocks invented probabilities.'}
        </p>
      )}
      {loading && (
        <div className="space-y-1.5" aria-hidden="true">
          <div className="fw-skeleton h-3 w-full" />
          <div className="fw-skeleton h-3 w-11/12" />
          <div className="fw-skeleton h-3 w-2/3" />
        </div>
      )}
      {error && !offline && (
        <p role="alert" className="text-xs text-[var(--fw-demo)]">
          {error}
        </p>
      )}
      {data && (
        <div className="space-y-2 text-sm fw-text-2 fw-sheet-in">
          <p className="fw-text leading-relaxed">{data.summary}</p>
          {data.verifiedFactors?.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-[13px]">
              {data.verifiedFactors.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          )}
          {data.weatherInfluence && <p className="text-[13px]">{data.weatherInfluence}</p>}
          {data.actionableSteps?.length > 0 && (
            <ul className="list-disc pl-5 space-y-0.5 text-[13px]">
              {data.actionableSteps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] fw-muted border-t border-[var(--fw-border)] pt-1.5">{data.dataLimitations}</p>
        </div>
      )}
    </div>
  );
};

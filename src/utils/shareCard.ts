/**
 * Renders a shareable "khoroo risk card" PNG (1080×1350, Instagram/Facebook
 * portrait) entirely on a canvas — no server, no third-party service.
 */
import type { RiskLevel } from '../types';

export interface ShareCardInput {
  title: string;
  subtitle: string;
  score: number;
  level: RiskLevel;
  levelLabel: string;
  drivers: string[];
  weatherLine: string;
  tips: string[];
  stamp: string;
  provenance: string;
  isMn: boolean;
}

const COLORS: Record<RiskLevel, string> = {
  low: '#1BA784',
  moderate: '#F2B10F',
  high: '#F06A1D',
  very_high: '#C3123A',
};

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderShareCard(input: ShareCardInput): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  try {
    await document.fonts?.ready;
  } catch {
    /* fonts optional */
  }
  const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  const mono = "ui-monospace, 'SF Mono', 'Cascadia Code', Consolas, monospace";

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#070b1c');
  g.addColorStop(0.6, '#121a3d');
  g.addColorStop(1, '#2a1020');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const accent = COLORS[input.level];
  const glow = ctx.createRadialGradient(W * 0.78, 380, 20, W * 0.78, 380, 520);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ff633c';
  ctx.font = `700 34px ${mono}`;
  ctx.fillText('FIREWATCH UB', 80, 120);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `500 26px ${sans}`;
  ctx.fillText(input.isMn ? 'Галын эрсдэлийн карт' : 'Fire-risk card', 80, 162);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 64px ${sans}`;
  wrap(ctx, input.title, 560).slice(0, 2).forEach((l, i) => ctx.fillText(l, 80, 280 + i * 74));
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `500 30px ${sans}`;
  ctx.fillText(input.subtitle, 80, 440);

  // score ring
  const cx = W - 250;
  const cy = 330;
  const r = 150;
  ctx.lineWidth = 26;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * Math.max(2, input.score)) / 100);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = `800 110px ${mono}`;
  ctx.fillText(String(input.score), cx, cy + 30);
  ctx.font = `600 28px ${sans}`;
  ctx.fillStyle = accent;
  ctx.fillText(input.levelLabel, cx, cy + 82);
  ctx.textAlign = 'left';

  let y = 560;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `700 24px ${mono}`;
  ctx.fillText(input.isMn ? 'ЯАГААД?' : 'WHY?', 80, y);
  y += 46;
  ctx.font = `500 30px ${sans}`;
  for (const d of input.drivers.slice(0, 3)) {
    const lines = wrap(ctx, d, W - 200);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(94, y - 10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ebff';
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 120, y + i * 40));
    y += 40 * Math.min(2, lines.length) + 22;
  }

  y += 10;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `700 24px ${mono}`;
  ctx.fillText(input.isMn ? 'ЮУ ХИЙХ ВЭ?' : 'WHAT TO DO', 80, y);
  y += 44;
  ctx.font = `500 28px ${sans}`;
  ctx.fillStyle = '#d8ddf5';
  for (const t of input.tips.slice(0, 3)) {
    const lines = wrap(ctx, `• ${t}`, W - 170);
    lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, 80, y + i * 38));
    y += 38 * Math.min(2, lines.length) + 14;
  }

  // emergency strip
  ctx.fillStyle = '#C3123A';
  ctx.fillRect(0, H - 210, W, 96);
  ctx.fillStyle = '#fff';
  ctx.font = `800 40px ${sans}`;
  ctx.fillText(input.isMn ? 'Гал гарвал: 101 · Яаралтай: 105' : 'Fire: 101 · Emergency: 105', 80, H - 148);

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `500 22px ${mono}`;
  ctx.fillText(input.weatherLine, 80, H - 66);
  ctx.fillText(`${input.provenance} · ${input.stamp}`, 80, H - 32);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

/** Uses the native share sheet when available (mobile), otherwise downloads the PNG. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return 'shared';
    } catch {
      /* user cancelled → fall through to download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}

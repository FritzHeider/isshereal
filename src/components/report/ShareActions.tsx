'use client';

import React, { useState } from 'react';
import { Glyph } from '@/components/Glyph';
import { toast } from '@/components/Toast';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const TONES = {
  low: { bg: '#dcfce7', fg: '#166534' },
  mid: { bg: '#fef3c7', fg: '#92400e' },
  high: { bg: '#fee2e2', fg: '#991b1b' },
} as const;

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Shorten text with an ellipsis until it fits the given width. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

/**
 * Share actions for a report: copy the link, or save the result as a
 * 1200 x 630 image. The image is the same white card as the page: handle,
 * verdict, real and fake shares, and the green and red bar.
 */
export function ShareActions({
  handle,
  name,
  platform,
  realPct,
  fakePct,
  verdict,
  tone,
}: {
  handle: string;
  name: string;
  platform: string;
  realPct: number;
  fakePct: number;
  verdict: string;
  tone: 'low' | 'mid' | 'high';
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast('Link copied. Anyone with it sees the same report.', 'success');
      setTimeout(() => setCopied(false), 2400);
    } catch {
      toast('Your browser blocked the clipboard. Copy the address bar instead.', 'error');
    }
  };

  const save = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ink = '#0f172a';
    const subtle = '#64748b';
    const line = '#e5e7eb';
    const accent = '#2457d6';
    const good = '#0e7a53';
    const bad = '#b91c1c';

    // Page: the same soft blue-to-white band as the site header.
    const band = ctx.createLinearGradient(0, 0, 0, 630);
    band.addColorStop(0, '#f5f8ff');
    band.addColorStop(1, '#ffffff');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, 1200, 630);

    // Card
    const cx = 60;
    const cy = 50;
    const cw = 1080;
    const ch = 530;
    roundedRect(ctx, cx, cy, cw, ch, 28);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = line;
    ctx.stroke();

    const left = cx + 56;
    const right = cx + cw - 56;
    const inner = right - left;
    ctx.textBaseline = 'alphabetic';

    // Site name and platform
    ctx.fillStyle = accent;
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText('isshereal.com', left, cy + 70);
    ctx.fillStyle = subtle;
    ctx.font = `500 24px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${platform} fake follower check`, right, cy + 70);
    ctx.textAlign = 'left';

    // Verdict pill (measured first so the handle can leave room for it)
    ctx.font = `700 28px ${FONT}`;
    const pillW = ctx.measureText(verdict).width + 56;
    const pillH = 58;
    const pillX = right - pillW;
    const pillY = cy + 112;
    roundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = TONES[tone].bg;
    ctx.fill();
    ctx.fillStyle = TONES[tone].fg;
    ctx.fillText(verdict, pillX + 28, pillY + 39);

    // Handle and name
    ctx.fillStyle = ink;
    ctx.font = `800 68px ${FONT}`;
    ctx.fillText(fit(ctx, handle, inner - pillW - 32), left, cy + 162);
    ctx.fillStyle = subtle;
    ctx.font = `500 28px ${FONT}`;
    ctx.fillText(fit(ctx, name, inner), left, cy + 208);

    // Divider
    ctx.fillStyle = line;
    ctx.fillRect(left, cy + 238, inner, 2);

    // Real and fake shares
    const col2 = left + inner / 2;
    ctx.fillStyle = subtle;
    ctx.font = `500 26px ${FONT}`;
    ctx.fillText('Real followers', left, cy + 290);
    ctx.fillText('Fake followers', col2, cy + 290);
    ctx.font = `800 128px ${FONT}`;
    ctx.fillStyle = good;
    ctx.fillText(`${realPct}%`, left - 4, cy + 408);
    ctx.fillStyle = bad;
    ctx.fillText(`${fakePct}%`, col2 - 4, cy + 408);

    // Split bar
    const barY = cy + 446;
    const barH = 22;
    const realW = Math.round((inner * Math.max(0, Math.min(100, realPct))) / 100);
    ctx.save();
    roundedRect(ctx, left, barY, inner, barH, barH / 2);
    ctx.clip();
    ctx.fillStyle = bad;
    ctx.fillRect(left, barY, inner, barH);
    ctx.fillStyle = good;
    ctx.fillRect(left, barY, realW, barH);
    ctx.restore();

    ctx.fillStyle = subtle;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText('A score is evidence about an audience, not a verdict on a person.', left, cy + 504);

    const a = document.createElement('a');
    a.download = `${handle.replace('@', '')}-report.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
    toast('Report saved as an image.', 'success');
  };

  return (
    <>
      <button type="button" className="dh-btn dh-btn--ghost" onClick={copy}>
        <Glyph name={copied ? 'check' : 'copy'} size={18} />
        {copied ? 'Link copied' : 'Copy link'}
      </button>
      <button type="button" className="dh-btn dh-btn--ghost" onClick={save}>
        <Glyph name="export" size={18} />
        Save as image
      </button>
    </>
  );
}

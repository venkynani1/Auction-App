import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useServerNow } from './fb';
import { bidLadder, money, ROUND_META } from './engine';
import { cx } from '../components/ui';

/** Seconds left until a server-time deadline, as a glowing ring that pulses in the last seconds. */
export function Countdown({ deadline, total, size = 120, label }: { deadline: number | null | undefined; total: number; size?: number; label?: string }) {
  const now = useServerNow(100);
  if (!deadline) return null;
  const ms = Math.max(0, deadline - now);
  const secs = Math.ceil(ms / 1000);
  const frac = Math.min(1, ms / (total * 1000));
  const r = 44;
  const danger = secs <= 3 && secs > 0;
  const color = secs === 0 ? '#ff3b55' : danger ? '#ff3b55' : secs <= Math.min(10, total / 2) ? '#ffc83d' : '#22e3ff';
  // tick marks around the ring
  const ticks = Math.min(total, 30);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="timer" aria-label={`${secs} seconds left`}>
      {danger && <span className="ring-pulse" style={{ ['--rc' as string]: color }} />}
      <div className="absolute inset-[6%] rounded-full" style={{ background: `radial-gradient(circle, ${color}22, transparent 70%)` }} />
      <svg viewBox="0 0 100 100" className="relative h-full w-full -rotate-90">
        {Array.from({ length: ticks }, (_, i) => {
          const a = (i / ticks) * Math.PI * 2, on = i / ticks < frac;
          return <line key={i} x1={50 + Math.cos(a) * 49} y1={50 + Math.sin(a) * 49} x2={50 + Math.cos(a) * 46.5} y2={50 + Math.sin(a) * 46.5} stroke={on ? color : '#1a2f5e'} strokeWidth="1.2" strokeLinecap="round" />;
        })}
        <circle cx="50" cy="50" r={r - 4} fill="none" stroke="#0d1b3d" strokeWidth="6" />
        <circle cx="50" cy="50" r={r - 4} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={2 * Math.PI * (r - 4)} strokeDashoffset={2 * Math.PI * (r - 4) * (1 - frac)} style={{ transition: 'stroke-dashoffset .1s linear, stroke .3s', filter: `drop-shadow(0 0 6px ${color})` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div key={danger ? secs : 'n'} className={cx('font-[family-name:var(--font-display)] font-bold leading-none num', danger && 'animate-count')} style={{ fontSize: size * 0.36, color: secs <= 3 ? color : undefined, textShadow: `0 0 ${size * 0.12}px ${color}88` }}>{secs}</div>
          {label && <div className="label mt-0.5" style={{ fontSize: Math.max(9, size * 0.07), color: secs === 0 ? color : undefined }}>{secs === 0 ? 'TIME UP' : label}</div>}
        </div>
      </div>
    </div>
  );
}

/**
 * How bids go up, shown to everyone: the rule in words plus the next few bids, the first one highlighted.
 * `from` = the next valid bid (the opening price when nobody has bid yet).
 */
export function BidLadder({ grid, from, n = 6, big = false, className }: { grid: { inc: number; incCr: number }; from: number; n?: number; big?: boolean; className?: string }) {
  const steps = bidLadder(grid, from, n);
  return (
    <div className={cx('min-w-0', className)}>
      <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 text-muted', big ? 'text-[clamp(13px,1.25vw,22px)]' : 'text-xs')}>
        <span>Up to ₹1 Cr: <b className="text-fg">+{money(grid.inc)}</b> a bid</span>
        <span className="text-dim">·</span>
        <span>From ₹1 Cr: <b className="text-fg">+₹{grid.incCr / 100} Cr</b> (1.25 → 1.5 → 1.75 Cr…)</span>
      </div>
      <div className={cx('mt-1.5 flex flex-wrap items-center', big ? 'gap-[.6vw]' : 'gap-1.5')}>
        {steps.map((v, i) => (
          <span key={v} className={cx('a-pop inline-flex items-center rounded-xl border font-[family-name:var(--font-display)] font-bold num', big ? 'px-[.9vw] py-[.5vh] text-[clamp(16px,1.7vw,32px)]' : 'px-2.5 py-1 text-sm',
            i === 0 ? 'border-gold bg-gold/15 text-gold shadow-[0_0_24px_-6px_#ffc83d]' : 'border-line-2 bg-ink/40 text-muted')} style={{ animationDelay: `${i * 0.05}s` }}>
            {i === 0 && <span className={cx('mr-1.5 font-[family-name:var(--font-body)] font-semibold uppercase tracking-wider', big ? 'text-[.55em]' : 'text-[10px]')}>Next</span>}{money(v)}
          </span>
        ))}
        <span className="text-dim">…</span>
      </div>
    </div>
  );
}

/** The moving neon backdrop behind every Code & Chaos screen. `lite` drops the grid floor (phones). */
export function Backdrop({ lite = false, dots = 18 }: { lite?: boolean; dots?: number }) {
  const ps = useMemo(() => Array.from({ length: dots }, (_, i) => ({
    left: `${(i * 53) % 100}%`, dur: `${14 + ((i * 7) % 12)}s`, delay: `-${(i * 3.7) % 20}s`, o: 0.25 + ((i * 13) % 50) / 100, s: 2 + (i % 3),
  })), [dots]);
  return (
    <div className={cx('cc-backdrop', lite && 'lite')} aria-hidden>
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <div className="horizon" /><div className="floor" />
      {ps.map((p, i) => <span key={i} className="dot" style={{ left: p.left, animationDuration: p.dur, animationDelay: p.delay, width: p.s, height: p.s, ['--o' as string]: p.o }} />)}
      <div className="noise" />
    </div>
  );
}

/** A number that rolls to its new value. */
export function RollNumber({ value, format = (n: number) => String(Math.round(n)), ms = 700, className }: { value: number; format?: (n: number) => string; ms?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    if (a === b) return;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(step); else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = b; };
  }, [value, ms]);
  return <span className={cx('num', className)}>{format(shown)}</span>;
}

/** Short vibration on phones that support it (answer locked, you won the lot…). */
export const buzz = (p: number | number[] = 30) => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };

/** Remounts its children (replaying their entry animation) whenever `k` changes. */
export function Scene({ k, children, className }: { k: string; children: React.ReactNode; className?: string }) {
  return <div key={k} className={cx('a-up', className)}>{children}</div>;
}

export function useLeft(deadline: number | null | undefined) {
  const now = useServerNow(200);
  return deadline ? Math.max(0, deadline - now) : 0;
}

export function QR({ text, className }: { text: string; className?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { margin: 1, width: 720, errorCorrectionLevel: 'M', color: { dark: '#050A18', light: '#FFFFFF' } })
      .then((u) => alive && setSrc(u)).catch(() => alive && setSrc(''));
    return () => { alive = false; };
  }, [text]);
  return (
    <div className={cx('aspect-square overflow-hidden rounded-2xl bg-white p-2', className)}>
      {src ? <img src={src} alt="QR code to join the game" className="h-full w-full" style={{ imageRendering: 'pixelated' }} /> : null}
    </div>
  );
}

export function CodeBlock({ code, className }: { code: string; className?: string }) {
  if (!code) return null;
  return <pre className={cx('code-block overflow-x-auto rounded-xl border border-line bg-ink/80 px-4 py-3 text-left', className)}><code>{code}</code></pre>;
}

export function TeamBadge({ no, size = 'md', className }: { no: number | null | undefined; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  if (no === null || no === undefined) return null;
  const s = { sm: 'h-6 min-w-6 text-xs px-1.5', md: 'h-8 min-w-8 text-sm px-2', lg: 'h-12 min-w-12 text-2xl px-3', xl: 'h-[clamp(56px,8vw,120px)] min-w-[clamp(56px,8vw,120px)] text-[clamp(28px,4.5vw,64px)] px-4' }[size];
  return <span className={cx('inline-grid shrink-0 place-items-center rounded-xl border border-info/50 bg-info/10 font-[family-name:var(--font-display)] font-bold text-info num', s, className)}>T{no}</span>;
}

export function RoundChip({ round, className }: { round: number; className?: string }) {
  const m = ROUND_META[round] ?? ROUND_META[1]!;
  return <span className={cx('label inline-flex items-center gap-1.5', className)} style={{ color: m.color }}><span className="inline-block h-2 w-2 rounded-full" style={{ background: m.color, boxShadow: `0 0 10px ${m.color}` }} />{round === 0 ? 'PRACTICE' : `ROUND ${round}`} · {m.name}</span>;
}

export function Partic({ p }: { p: string }) {
  const map: Record<string, [string, string]> = {
    open: ['OPEN', 'Everyone answers. Owner gets full points, others a share.'],
    exclusive: ['EXCLUSIVE', 'Only the winning team answers.'],
    steal: ['STEAL', 'Owner answers first. If they miss, others can steal.'],
    all: ['FREE FOR ALL', 'Every team answers. No bidding.'],
  };
  const [t, d] = map[p] ?? ['', ''];
  return <span title={d} className="rounded-md border border-violet/50 bg-violet/15 px-2 py-0.5 font-[family-name:var(--font-cond)] text-xs font-bold tracking-widest text-[#c3b1ff]">{t}</span>;
}

export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Medium / Hard badge for a question. */
export function DiffChip({ d, className = '' }: { d: string; className?: string }) {
  const hard = d === 'Hard';
  return <span className={`chip ${hard ? 'border-live/50 bg-live/15 text-live shadow-[0_0_18px_-6px_#ff3b55]' : 'border-gold/40 bg-gold/10 text-gold'} ${className}`}>{d === 'Hard' ? '🔥 Hard' : d === 'Easy' ? '🌱 Easy' : '⚡ ' + d}</span>;
}

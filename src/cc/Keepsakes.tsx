// Team selfie → access pass → memories (pass, question cards, scorecard, selfie, LinkedIn post).
// The team's phone and every teammate who scans the share QR see the same thing; each person picks
// their own name so the LinkedIn post is written for them.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { zipSync } from 'fflate';
import { listen, memLink, P, signIn, uploadSelfie } from './fb';
import type { MemProfile } from './engine';
import { canvasBlob, renderPass, renderQuestionCard, renderScorecard, saveBlob } from './cards';
import { copyText, linkedInPost, normMem, ordinal, passId, prepareSelfie, type MemRecord } from './memories';
import { Btn, cx } from '../components/ui';
import { Backdrop } from './ui';

const slug = (s: string) => s.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'team';

export function useMem(code: string, key: string | null | undefined) {
  const [m, setM] = useState<MemRecord | null | undefined>(undefined);
  useEffect(() => {
    if (!key) return;
    let off: (() => void) | undefined, alive = true;
    void (async () => {
      await signIn().catch(() => {});
      const o = await listen<MemRecord>(P(code, `mem/${key}`), (v) => setM(normMem(v)), () => setM(null));
      if (alive) off = o; else o();
    })();
    return () => { alive = false; off?.(); };
  }, [code, key]);
  return m;
}

/** Registration step 2: the team selfie (camera or gallery). */
export function SelfieStep({ code, team, mk, name, members, onDone }: { code: string; team: number; mk: string; name: string; members: string[]; onDone: (selfie: string) => void }) {
  const [prep, setPrep] = useState<string | null>(null);
  const [busy, setBusy] = useState<'prep' | 'send' | null>(null);
  const [err, setErr] = useState('');
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const choose = async (f?: File) => {
    if (!f) return;
    setBusy('prep'); setErr('');
    try { setPrep(await prepareSelfie(f)); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); }
  };
  const send = async () => {
    if (!prep) return;
    setBusy('send'); setErr('');
    const r = await uploadSelfie(code, team, mk, prep);
    setBusy(null);
    if (r === 'ok') onDone(prep);
    else setErr(r === 'offline' ? 'No connection. Check your internet and try again.' : 'Could not save the photo. Ask the host to check your team.');
  };
  return (
    <section className="stagger flex flex-col gap-4">
      <Steps at={2} />
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-bold uppercase leading-none">Team <span className="cyan-text">selfie</span></h1>
        <p className="mt-2 text-muted">Squeeze in, <b className="text-fg">{name}</b>! It goes on your access pass and your memories. It is never shown on the big screen.</p>
        <p className="mt-1 text-sm text-dim">{members.join(' · ')}</p>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="user" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gallery} type="file" accept="image/*" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
      {prep
        ? <img src={prep} alt="Your team selfie" className="a-pop w-full rounded-2xl border border-info/40 shadow-[0_0_50px_-14px_#22e3ff]" />
        : (
          <button type="button" onClick={() => camera.current?.click()} className="hero-border grid aspect-[4/3] place-items-center rounded-2xl bg-panel/60 px-8 text-center text-muted">
            <span><span className="a-float block text-6xl">📸</span><span className="mt-2 block">{busy === 'prep' ? 'Preparing photo…' : 'Everyone in the frame, then tap here'}</span></span>
          </button>
        )}
      {err && <p role="alert" className="rounded-lg bg-live/10 px-3 py-2 text-sm text-live">{err}</p>}
      {prep ? (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <Btn variant="ghost" size="lg" disabled={!!busy} onClick={() => camera.current?.click()}>Retake</Btn>
          <Btn variant="primary" size="xl" disabled={!!busy} onClick={send}>{busy === 'send' ? 'Uploading…' : 'USE THIS PHOTO'}</Btn>
        </div>
      ) : (
        <div className="grid gap-2">
          <Btn variant="primary" size="xl" disabled={!!busy} onClick={() => camera.current?.click()}>📸 TAKE TEAM SELFIE</Btn>
          <Btn variant="ghost" disabled={!!busy} onClick={() => gallery.current?.click()}>Upload a photo instead</Btn>
        </div>
      )}
      <p className="text-xs text-dim">Everyone in the photo agrees to it appearing on your pass and in your team's memories.</p>
    </section>
  );
}

export function Steps({ at }: { at: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest">
      {['Team', 'Selfie', 'Pass'].map((t, i) => (
        <li key={t} className={cx('flex items-center gap-2', i + 1 <= at ? 'text-info' : 'text-dim')}>
          <span className={cx('grid h-6 w-6 place-items-center rounded-full border text-[11px]', i + 1 < at ? 'border-info bg-info text-ink' : i + 1 === at ? 'border-info' : 'border-line-2')}>{i + 1 < at ? '✓' : i + 1}</span>{t}
          {i < 2 && <span className="h-px w-5 bg-line-2" />}
        </li>
      ))}
    </ol>
  );
}

/** The access pass as an image (drawn on a canvas so the download looks the same on every phone). */
export function PassCard({ prof, selfie, className }: { prof: MemProfile; selfie: string | null | undefined; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let live = true;
    renderPass(prof, selfie).then((c) => { if (live) { canvas.current = c; setUrl(c.toDataURL('image/jpeg', 0.88)); } }).catch((e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [prof, selfie]);
  return (
    <div className={cx('flex flex-col items-center gap-3', className)}>
      {url
        ? <img src={url} alt={`Access pass for ${prof.name}, team ${prof.team}: ${prof.members.join(', ')}`} className="a-flip w-full max-w-sm rounded-[22px] shadow-[0_0_60px_rgba(34,227,255,.35)]" />
        : <div className="grid aspect-[1080/1760] w-full max-w-sm place-items-center rounded-[22px] bg-panel text-muted"><span className="flex items-center gap-2">{err ?? <>Printing your pass <span className="typing text-info"><span /><span /><span /></span></>}</span></div>}
      <Btn variant="gold" size="lg" className="w-full max-w-sm" disabled={!url} onClick={async () => canvas.current && saveBlob(await canvasBlob(canvas.current), `${passId(prof)}-access-pass.png`)}>⬇ Download access pass</Btn>
    </div>
  );
}

async function buildZip(m: MemRecord, me: string | null, onStep: (s: string) => void) {
  const p = m.prof!, d = m.data!;
  const files: Record<string, Uint8Array> = {};
  // JPEG keeps the ZIP small enough to download quickly on venue Wi-Fi.
  const png = async (c: HTMLCanvasElement) => new Uint8Array(await (await canvasBlob(c, 'image/jpeg', 0.9)).arrayBuffer());
  onStep('Printing your access pass…');
  files['01-access-pass.jpg'] = await png(await renderPass(p, m.selfie));
  onStep('Drawing your scorecard…');
  files['02-final-scorecard.jpg'] = await png(await renderScorecard(p, d, m.selfie));
  for (const [i, q] of d.questions.entries()) {
    onStep(`Question ${i + 1} of ${d.questions.length}…`);
    files[`questions/${String(i + 1).padStart(2, '0')}-${slug(q.title)}.jpg`] = await png(await renderQuestionCard(p, q, i + 1));
  }
  if (m.selfie?.startsWith('data:image/')) {
    const b64 = m.selfie.split(',')[1] ?? '';
    files['team-selfie.jpg'] = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  }
  const enc = new TextEncoder();
  for (const who of me ? [me] : p.members) files[`linkedin-post-${slug(who)}.txt`] = enc.encode(linkedInPost(p, d, who) + '\n');
  files['README.txt'] = enc.encode([
    `${p.event} · ${p.date}`,
    `Team ${p.team}: ${p.name}`,
    `Members: ${p.members.join(', ')}`,
    p.college ? `College: ${p.college}` : '',
    `Final position: ${d.rank ? `${ordinal(d.rank)} of ${d.teamCount}` : '–'} · ${d.points} points · ${d.correct} correct answers`,
    '',
    'Inside: your access pass, the final scorecard, a card for every question your team played',
    '(the question, what you answered and the points), your team selfie and a LinkedIn post ready to paste.',
  ].filter(Boolean).join('\n') + '\n');
  onStep('Zipping…');
  const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [v, { level: k.endsWith('.txt') ? 6 : 0 }]])) as Parameters<typeof zipSync>[0]);
  return new Blob([zipped as BlobPart], { type: 'application/zip' });
}

/** Memories: download everything, share with teammates (QR), copy a LinkedIn post written for you. */
export function MemoriesPanel({ code, mk, m, shareable }: { code: string; mk: string; m: MemRecord; shareable: boolean }) {
  const p = m.prof!, d = m.data!;
  const [me, setMe] = useState<string | null>(() => { try { return localStorage.getItem(`cc:me:${mk}`); } catch { return null; } });
  const [step, setStep] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [showPost, setShowPost] = useState(false);
  const link = memLink(code, mk);
  const pickMe = (x: string) => { setMe(x); setShowPost(false); try { localStorage.setItem(`cc:me:${mk}`, x); } catch { /* */ } };
  const post = linkedInPost(p, d, me);
  return (
    <section className="panel hero-border a-up flex flex-col gap-4 p-5" style={{ ['--hb1' as string]: '#ffc83d' }}>
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold uppercase">Your <span className="gold-text">memories</span> 📸</h2>
        <p className="mt-1 text-sm text-muted">Access pass, scorecard, a card for every question you played, your selfie and a LinkedIn post.</p>
      </div>
      <div>
        <span className="label">Who are you?</span>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {p.members.map((x) => (
            <button key={x} onClick={() => pickMe(x)} className={cx('opt-btn tile truncate px-3 py-2.5 text-sm font-semibold', me === x ? 'border-info bg-info/15 text-info shadow-[0_0_24px_-8px_#22e3ff]' : '')}>{me === x ? '✓ ' : ''}{x}</button>
          ))}
        </div>
        <p className="mt-1 text-xs text-dim">Your LinkedIn post is written for you, naming your teammates.</p>
      </div>
      <Btn variant="primary" size="xl" disabled={!!step} onClick={async () => {
        setMsg(null);
        try { saveBlob(await buildZip(m, me, setStep), `CodeAndChaos-Memories-${slug(p.name)}.zip`); setMsg({ ok: true, t: 'Memories downloaded. Open the ZIP to see your pass, cards and post.' }); }
        catch (e) { setMsg({ ok: false, t: (e as Error).message }); } finally { setStep(null); }
      }}>{step ?? '⬇ DOWNLOAD MEMORIES'}</Btn>
      <Btn variant="ghost" size="lg" disabled={!me} onClick={async () => {
        const ok = await copyText(post);
        setShowPost(true);
        setMsg(ok ? { ok: true, t: 'LinkedIn post copied. Paste it into a new LinkedIn post and add your team selfie or scorecard.' } : { ok: false, t: 'Could not copy automatically: select the text below and copy it.' });
      }}>{me ? `📋 Copy LinkedIn post for ${me.split(' ')[0]}` : 'Pick your name to get your LinkedIn post'}</Btn>
      {shareable && (
        <Btn variant="ghost" size="lg" onClick={async () => setQr(qr ? null : await QRCode.toDataURL(link, { margin: 1, width: 640, color: { dark: '#070a12', light: '#ffffff' } }))}>{qr ? 'Hide the QR code' : '📱 Share with teammates'}</Btn>
      )}
      {qr && (
        <figure className="flex flex-col items-center gap-2 rounded-2xl bg-panel-2 p-4">
          <img src={qr} alt={`QR code that opens your team's pass and memories: ${link}`} className="w-full max-w-64 rounded-xl" />
          <figcaption className="text-center text-sm text-muted">Teammates scan this to download the same pass, photos and memories, each with their own LinkedIn post.</figcaption>
          <button className="text-sm text-info underline" onClick={async () => setMsg((await copyText(link)) ? { ok: true, t: 'Link copied.' } : { ok: false, t: 'Could not copy. Long-press the QR instead.' })}>Copy the link instead</button>
        </figure>
      )}
      {msg && <p role="status" className={cx('rounded-lg px-3 py-2 text-sm', msg.ok ? 'bg-ok/10 text-ok' : 'bg-live/10 text-live')}>{msg.t}</p>}
      {showPost && <textarea readOnly aria-label="Your LinkedIn post" className="field min-h-72 text-sm" value={post} onFocus={(e) => e.currentTarget.select()} />}
    </section>
  );
}

/** Share QR for the pass (works from the moment the team registers, long before the memories unlock). */
export function ShareQR({ code, mk }: { code: string; mk: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const link = memLink(code, mk);
  return (
    <div className="w-full max-w-sm">
      {!qr
        ? <Btn variant="ghost" size="lg" className="w-full" onClick={async () => setQr(await QRCode.toDataURL(link, { margin: 1, width: 640, color: { dark: '#070a12', light: '#ffffff' } }))}>📱 Teammates: get the pass on your phone</Btn>
        : (
          <figure className="flex flex-col items-center gap-2 rounded-2xl bg-panel-2 p-4">
            <img src={qr} alt={`QR code for your team's pass: ${link}`} className="w-full max-w-60 rounded-xl" />
            <figcaption className="text-center text-sm text-muted">Teammates scan this to save the pass. The same link gives them the memories at the end.</figcaption>
            <button className="text-sm text-muted underline" onClick={() => setQr(null)}>Hide</button>
          </figure>
        )}
    </div>
  );
}

/** #mem/CODE/KEY: what teammates open from the share QR. No login needed. */
export function MemoriesPage({ code, mk }: { code: string; mk: string }) {
  const m = useMem(code, mk);
  if (m === undefined) return <MemShell><p className="panel p-6 text-center text-muted">Opening your team's pass…</p></MemShell>;
  if (!m || !m.prof) return <MemShell><p className="panel p-6 text-center text-muted">This link isn't ready yet. Ask your team to finish registering, then scan again.</p></MemShell>;
  const p = m.prof;
  return (
    <MemShell>
      <div className="flex flex-col gap-5">
        <div>
          <p className="label">{p.event}{p.date ? ` · ${p.date}` : ''}</p>
          <h1 className="a-flip mt-1 font-[family-name:var(--font-display)] text-5xl font-bold uppercase leading-none cyan-text">{p.name}</h1>
          <p className="mt-2 text-muted">Team {p.team} · {p.members.join(', ')}</p>
        </div>
        {m.data?.ready ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat k="Position" v={m.data.rank ? ordinal(m.data.rank) : '–'} sub={`of ${m.data.teamCount}`} />
              <Stat k="Points" v={String(m.data.points)} />
              <Stat k="Correct" v={String(m.data.correct)} />
            </div>
            <MemoriesPanel code={code} mk={mk} m={m} shareable={false} />
            <QuestionList m={m} />
          </>
        ) : <p className="rounded-xl border border-info/30 bg-info/10 px-4 py-3 text-sm text-info">Your memories (question cards, scorecard and LinkedIn post) unlock when the host finishes the auction. Keep this page: it updates by itself.</p>}
        <PassCard prof={p} selfie={m.selfie} />
      </div>
    </MemShell>
  );
}

export function QuestionList({ m }: { m: MemRecord }) {
  const qs = m.data?.questions ?? [];
  if (!qs.length) return null;
  return (
    <div className="panel a-up p-4">
      <h3 className="font-[family-name:var(--font-display)] text-xl font-bold uppercase">Your questions</h3>
      <ul className="stagger mt-2 flex flex-col gap-2">
        {qs.map((q, i) => (
          <li key={i} className="tile grid grid-cols-[1fr_auto] items-center gap-3 px-3 py-2">
            <div className="min-w-0">
              <p className="text-xs text-muted">{q.label} · {q.how === 'bought' ? 'won at auction' : q.how === 'steal' ? 'stolen' : 'open to all'}</p>
              <p className="truncate font-semibold">{q.title}</p>
            </div>
            <span className={cx('font-[family-name:var(--font-display)] text-2xl font-bold num', q.correct ? 'text-ok' : 'text-dim')}>{q.correct ? `+${q.pts}` : '0'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return <div className="tile a-pop p-3 text-center"><div className="label">{k}</div><div className="font-[family-name:var(--font-display)] text-3xl font-bold num">{v}{sub && <span className="ml-1 text-sm font-normal text-muted">{sub}</span>}</div></div>;
}

function MemShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-cc relative min-h-[100dvh] pb-10">
      <Backdrop lite dots={10} />
      <header className="glass relative z-10 border-b border-white/5 px-4 py-3"><div className="mx-auto max-w-xl font-[family-name:var(--font-display)] text-xl font-bold uppercase"><span className="cyan-text">Code</span> <span className="text-gold">&amp;</span> <span className="cyan-text">Chaos</span> <span className="ml-2 text-sm font-semibold text-muted">· Memories</span></div></header>
      <main className="relative z-10 mx-auto max-w-xl px-4 py-5">{children}</main>
    </div>
  );
}

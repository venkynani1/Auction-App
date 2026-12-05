// Projector view: read-only, driven entirely by the public game state the host publishes.
// Every phase has its own entrance: lot intro, live bidding, SOLD slam, secret answer, reveal, podium.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Pub, PubLot, PubRow } from './types';
import { normPub } from './types';
import { ccConfigured, joinLink, listen, P, signIn, startServerClock, useConnected, useServerNow } from './fb';
import * as E from './engine';
import { Backdrop, BidLadder, clock, CodeBlock, Countdown, DiffChip, QR, RollNumber } from './ui';
import { cx } from '../components/ui';
import { confetti, ConfettiLayer } from '../components/Confetti';
import { play, unlockAudio, type Sfx } from '../lib/sound';

const DISPLAY = 'font-[family-name:var(--font-display)]';
const nameOf = (pub: Pub, no: number | null | undefined) => (no === null || no === undefined ? '' : pub.names[String(no)] ?? `Team ${no}`);

export function Screen({ code }: { code: string }) {
  const [pub, setPub] = useState<Pub | null | undefined>(undefined);
  const [soundOn, setSoundOn] = useState(false);
  const connected = useConnected();
  useEffect(() => {
    if (!ccConfigured) return;
    let off: (() => void) | undefined, alive = true;
    void (async () => {
      await signIn().catch(() => {});
      void startServerClock();
      const o = await listen<Pub>(P(code, 'pub'), (v) => setPub(normPub(v)));
      if (alive) off = o; else o();
    })();
    return () => { alive = false; off?.(); };
  }, [code]);

  const sfx = (x: Sfx) => { if (soundOn && pub?.cfg.sound) play(x); };
  const fx = useCues(pub ?? null, sfx);

  if (!ccConfigured) return <Center>Firebase isn't set up for this site yet.</Center>;
  if (pub === undefined) return <Center><span className="typing text-info"><span /><span /><span /></span><div className="mt-3">Connecting</div></Center>;
  if (pub === null) return <Center>No event with code <b className="text-info">{code}</b>.</Center>;

  return (
    <div className="theme-cc relative flex min-h-screen flex-col overflow-hidden" onClick={() => { unlockAudio(); setSoundOn(true); }}>
      <Backdrop dots={26} />
      <ConfettiLayer />
      {fx && <div key={fx.id} className="flash" style={{ ['--fc' as string]: fx.color }} />}
      <TopBar pub={pub} code={code} connected={connected} />
      <main className="relative z-10 flex min-h-0 flex-1 flex-col px-[3vw] pb-[2.5vh]">
        <Body pub={pub} code={code} />
      </main>
      <div className="pointer-events-none fixed bottom-2 right-3 z-50 flex gap-2">
        {!soundOn && pub.cfg.sound && <span className="pointer-events-auto rounded-lg bg-panel/80 px-3 py-1.5 text-xs text-muted">Click anywhere to turn on sound</span>}
        <button className="pointer-events-auto rounded-lg bg-panel/70 px-3 py-1.5 text-xs text-muted opacity-40 hover:opacity-100" onClick={(e) => { e.stopPropagation(); try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); } catch { /* not allowed */ } }}>⛶ Full screen</button>
      </div>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="theme-cc relative grid min-h-screen place-items-center p-6 text-center text-2xl text-muted"><Backdrop /><div className="relative z-10">{children}</div></div>;
}

/** Sounds, confetti and a screen flash when the public state moves to a new step. */
function useCues(pub: Pub | null, sfx: (x: Sfx) => void) {
  const prev = useRef<string>('');
  const prevHigh = useRef<number>(0);
  const [fx, setFx] = useState<{ id: number; color: string } | null>(null);
  const flash = (color: string) => setFx({ id: Date.now(), color });
  useEffect(() => {
    if (!pub) return;
    const l = pub.lot;
    const key = `${pub.stage}|${l?.id ?? ''}|${l?.status ?? ''}|${pub.q?.win ?? ''}|${pub.final?.step ?? ''}`;
    if (key !== prev.current) {
      const had = prev.current !== '';
      prev.current = key;
      if (had) {
        if (pub.stage === 'final' && pub.final) {
          if (pub.final.step === 3) { sfx('win'); flash('#ffc83d'); confetti(['#22e3ff', '#ffc83d', '#8b5cff', '#ffffff'], 360, 'sides'); setTimeout(() => confetti(['#ffc83d', '#ffffff'], 200, 'top'), 900); }
          else if (pub.final.step > 0) { sfx('round'); flash('#22e3ff'); }
        } else if (l) {
          if (l.status === 'auction') { sfx('bell'); flash('#22e3ff'); }
          else if (l.status === 'settlement') sfx('closed');
          else if (l.status === 'sold') { sfx('hammer'); setTimeout(() => sfx('sold'), 350); flash('#ffc83d'); confetti(['#ffc83d', '#22e3ff', '#ffffff'], 160, 'top'); }
          else if (l.status === 'unsold') sfx('unsold');
          else if (l.status === 'answer') sfx('event');
          else if (l.status === 'steal') { sfx('event'); flash('#ff3b55'); }
          else if (l.status === 'vault') { sfx('card'); confetti(['#ff4fd8', '#8b5cff', '#ffffff'], 160, 'center'); }
          else if (l.status === 'results') { sfx('round'); flash(pub.res?.scores.length ? '#2fd58a' : '#8b5cff'); if (pub.res?.scores.length) confetti(['#2fd58a', '#22e3ff', '#ffffff'], 90, 'center'); }
        }
      }
    }
    const h = l?.high?.amount ?? 0;
    if (h && h !== prevHigh.current) sfx('bid');
    prevHigh.current = h;
  }, [pub, sfx]); // eslint-disable-line react-hooks/exhaustive-deps
  return fx;
}

function TopBar({ pub, code, connected }: { pub: Pub; code: string; connected: boolean }) {
  const now = useServerNow(500);
  const total = pub.schedule.reduce((a, b) => a + b, 0);
  const live = pub.stage !== 'registration' && pub.stage !== 'final';
  return (
    <header className="relative z-20 flex items-center gap-[2vw] px-[3vw] py-[1.8vh]">
      <div className="leading-none">
        <div className={cx(DISPLAY, 'text-[clamp(20px,2.3vw,42px)] font-bold uppercase tracking-wide')}><span className="cyan-text">Code</span> <span className="text-gold glow-gold">&amp;</span> <span className="cyan-text">Chaos</span></div>
        <div className="label mt-1 text-[clamp(10px,.85vw,14px)]">BID WARS 2.0{pub.name ? ` · ${pub.name}` : ''}</div>
      </div>
      {live && (
        <span className={cx('chip text-[clamp(11px,1vw,17px)]', pub.practice ? 'text-muted' : 'border-live/50 text-live')}>
          <span className={cx('h-2 w-2 rounded-full', pub.practice ? 'bg-muted' : 'bg-live animate-blink')} />{pub.practice ? 'Practice' : 'Live'}
        </span>
      )}
      <div className="ml-auto flex items-center gap-[1.2vw]">
        {pub.stage !== 'registration' && <span className="chip text-[clamp(10px,.9vw,15px)] text-muted">Join <b className="text-info">{code}</b></span>}
        {pub.clockStart && <span className={cx(DISPLAY, 'glass rounded-xl border border-line px-3 py-1 text-[clamp(16px,1.6vw,30px)] font-bold num')}>{clock(now - pub.clockStart)}<span className="text-[.6em] text-dim"> / {total}:00</span></span>}
        {!connected && <span className="rounded-lg bg-live/20 px-2 py-1 text-sm font-bold text-live animate-blink">RECONNECTING</span>}
      </div>
    </header>
  );
}

function Body({ pub, code }: { pub: Pub; code: string }) {
  if (pub.stage === 'registration') return <Lobby pub={pub} code={code} />;
  if (pub.stage === 'final' && pub.final) return <Final pub={pub} />;
  const l = pub.lot;
  if (!l || l.status === 'done' || l.status === 'skipped') return <Between pub={pub} />;
  return <LotStage pub={pub} l={l} />;
}

// ------------------------------------------------------------------------------------------- lobby
function Lobby({ pub, code }: { pub: Pub; code: string }) {
  const STEPS = [['📱', 'Scan the QR', 'one phone per team'], ['✍️', 'Team name', '+ all four names'], ['📸', 'Team selfie', 'everyone in the frame'], ['🎫', 'Access pass', 'download & share']];
  return (
    <div className="grid flex-1 items-center gap-[4vw] lg:grid-cols-[minmax(0,40vh)_1fr]">
      <div className="mx-auto w-full max-w-[44vh] text-center a-pop">
        <div className="hero-border a-float rounded-[28px] p-[1.2vh] glass" style={{ ['--hb1' as string]: '#22e3ff', ['--hb2' as string]: '#ffc83d' }}>
          <QR text={joinLink(code)} className="w-full rounded-[20px]" />
        </div>
        <div className="mt-4 label text-[clamp(11px,1vw,16px)]">Scan to register your team</div>
        <div className={cx(DISPLAY, 'mt-1 text-[clamp(26px,3vw,54px)] font-bold tracking-[.3em] text-info glow-cyan')}>{code}</div>
      </div>
      <div className="min-w-0">
        <h1 className={cx(DISPLAY, 'glitch text-[clamp(48px,7.5vw,150px)] font-bold uppercase leading-[.88] a-up')} data-text="Code & Chaos"><span className="cyan-text">Code</span> <span className="text-gold glow-gold">&amp;</span> <span className="cyan-text">Chaos</span></h1>
        <p className="mt-3 text-[clamp(16px,1.7vw,30px)] text-muted a-up" style={{ animationDelay: '.1s' }}>Bid smart · Think fast · Rule the arena</p>
        <div className="mt-[3vh] flex items-baseline gap-3 a-up" style={{ animationDelay: '.2s' }}>
          <RollNumber value={pub.registered.length} className={cx(DISPLAY, 'text-[clamp(56px,7vw,130px)] font-bold leading-none text-info glow-cyan')} />
          <span className="text-[clamp(18px,2vw,36px)] text-dim">/ {pub.allowed.length} teams in the arena</span>
        </div>
        <div className="mt-[2vh] flex max-h-[26vh] flex-wrap gap-[.6vw] overflow-hidden">
          {pub.registered.map((no) => (
            <span key={no} className="a-pop tile flex items-center gap-2 px-[.9vw] py-[.7vh] text-[clamp(13px,1.3vw,24px)] font-semibold shadow-[0_0_24px_-6px_rgba(34,227,255,.6)]">
              <span className={cx(DISPLAY, 'text-info num')}>T{no}</span><span className="max-w-[14em] truncate">{pub.names[String(no)] ?? ''}</span>
            </span>
          ))}
          {pub.registered.length === 0 && <span className="flex items-center gap-3 text-[clamp(16px,1.6vw,28px)] text-dim"><span className="typing text-info"><span /><span /><span /></span>Waiting for the first team</span>}
        </div>
        <div className="stagger mt-[3vh] grid grid-cols-2 gap-[1vw] xl:grid-cols-4">
          {STEPS.map(([i, t, d], k) => (
            <div key={t} className="tile p-[1vw]">
              <div className="flex items-center gap-2"><span className={cx(DISPLAY, 'grid h-[1.8em] w-[1.8em] place-items-center rounded-full bg-info/15 text-[clamp(12px,1vw,18px)] font-bold text-info')}>{k + 1}</span><span className="text-[clamp(18px,1.8vw,32px)]">{i}</span></div>
              <div className="mt-1 text-[clamp(14px,1.3vw,24px)] font-bold">{t}</div>
              <div className="text-[clamp(11px,1vw,18px)] text-muted">{d}</div>
            </div>
          ))}
        </div>
        {!pub.regOpen && <p className="mt-3 font-bold text-warn">Registration is closed.</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- lot
function LotStage({ pub, l }: { pub: Pub; l: PubLot }) {
  const hard = l.difficulty === 'Hard';
  const color = l.status === 'steal' ? '#ff3b55' : l.status === 'results' ? '#2fd58a' : l.status === 'sold' ? '#ffc83d' : hard ? '#ff4fd8' : '#22e3ff';
  return (
    <div className="grid min-h-0 flex-1 gap-[2vw] xl:grid-cols-[minmax(0,1fr)_minmax(280px,24vw)]">
      <section key={l.id} className="panel hero-border a-up relative flex min-h-0 flex-col overflow-hidden p-[2.4vw]" style={{ ['--hb1' as string]: color, ['--hb2' as string]: '#8b5cff', boxShadow: `0 0 120px -40px ${color}` }}>
        <div className="pointer-events-none absolute -right-[10%] -top-[30%] h-[70%] w-[50%] rounded-full opacity-30 blur-3xl transition-colors duration-700" style={{ background: color }} />
        <div className="relative flex flex-wrap items-center gap-3 a-right">
          <span className={cx(DISPLAY, 'text-[clamp(18px,1.8vw,34px)] font-bold tracking-widest')} style={{ color, textShadow: `0 0 20px ${color}` }}>{l.label}</span>
          {l.practice && <span className="chip text-[clamp(10px,.9vw,15px)]">Practice · dummy money</span>}
          {l.category && <span className="chip text-[clamp(10px,.9vw,15px)] text-muted">{l.category}</span>}
          {l.difficulty && <DiffChip d={l.difficulty} className="text-[clamp(11px,1vw,16px)]" />}
        </div>
        <h2 className={cx(DISPLAY, 'relative mt-[1vh] text-[clamp(38px,5.4vw,108px)] font-bold uppercase leading-[.92] a-flip')}>{l.kind === 'vault' ? `Mystery vault ${l.seq}` : l.title}</h2>
        <div className="relative flex min-h-0 flex-1 flex-col justify-center py-[2vh]">
          <div key={`${l.status}|${pub.q?.win ?? ''}`} className="a-up"><Phase pub={pub} l={l} /></div>
        </div>
      </section>
      <aside className="hidden min-h-0 flex-col gap-[1.5vw] xl:flex">
        <MiniBoard rows={pub.board} />
      </aside>
    </div>
  );
}

function Stat({ k, v, accent, delay = 0 }: { k: string; v: React.ReactNode; accent?: string; delay?: number }) {
  return (
    <div className="tile a-pop px-[1.4vw] py-[1.4vh]" style={{ animationDelay: `${delay}s` }}>
      <div className="label text-[clamp(10px,.9vw,15px)]">{k}</div>
      <div className={cx(DISPLAY, 'text-[clamp(24px,2.8vw,52px)] font-bold num')} style={{ color: accent, textShadow: accent ? `0 0 24px ${accent}66` : undefined }}>{v}</div>
    </div>
  );
}

function BigTeam({ pub, no, amount, tone = 'gold' }: { pub: Pub; no: number | null; amount: number; tone?: 'gold' | 'cyan' }) {
  return (
    <div key={`${no}-${amount}`} className="flex flex-wrap items-end gap-x-[1.5vw] gap-y-1 animate-bid-pop">
      <span className={cx(DISPLAY, 'text-[clamp(60px,8.5vw,170px)] font-bold leading-none num', tone === 'gold' ? 'gold-text' : 'cyan-text')} style={{ filter: 'drop-shadow(0 0 30px rgba(255,200,61,.35))' }}>{E.money(amount)}</span>
      {no !== null && <span className="mb-[1vh] min-w-0"><span className="label block text-[clamp(10px,.9vw,15px)]">Team {no}</span><span className={cx(DISPLAY, 'block max-w-[30vw] truncate text-[clamp(22px,2.6vw,50px)] font-bold uppercase leading-none')}>{nameOf(pub, no)}</span></span>}
    </div>
  );
}

function Phase({ pub, l }: { pub: Pub; l: PubLot }) {
  const vaultSealed = l.kind === 'vault' && !l.vault;
  const ring = Math.min(340, Math.max(150, window.innerHeight * 0.32));
  if (l.status === 'auction') {
    return (
      <div className="grid items-center gap-[3vw] lg:grid-cols-[auto_1fr]">
        <div className="a-pop"><Countdown deadline={l.deadline} total={pub.cfg.auctionSec} size={ring} label="BIDDING" /></div>
        <div className="flex min-w-0 flex-col gap-[2vh]">
          <div className="grid grid-cols-2 gap-[1vw]">
            {l.kind !== 'jackpot' && <Stat k="Opening bid" v={E.money(l.base)} accent="#ffc83d" delay={0.05} />}
            <Stat k="Reward" v={vaultSealed ? '???' : l.reward === null ? 'HIDDEN' : `${l.reward} pts`} accent={l.reward === null ? '#c3b1ff' : '#22e3ff'} delay={0.12} />
          </div>
          {l.mode === 'mobile' ? (
            l.high ? <BigTeam pub={pub} no={l.high.team} amount={l.high.amount} /> : <p className={cx(DISPLAY, 'text-[clamp(26px,3vw,56px)] font-bold uppercase text-info glow-cyan')}>📱 Bid on your phones now!</p>
          ) : (
            <div>
              {l.verbal?.amount ? <BigTeam pub={pub} no={l.verbal.team} amount={l.verbal.amount} /> : (
                <>
                  <p className={cx(DISPLAY, 'flex items-center gap-3 text-[clamp(28px,3.4vw,64px)] font-bold uppercase text-info glow-cyan')}><span className="inline-block a-wiggle" style={{ animationIterationCount: 'infinite', animationDuration: '1.4s' }}>✋</span> Bid out loud</p>
                  <p className="mt-1 text-[clamp(16px,1.6vw,28px)] text-muted">Raise your paddle and shout your bid.</p>
                </>
              )}
            </div>
          )}
          {l.kind !== 'jackpot' && (
            <BidLadder big grid={{ inc: pub.cfg.inc, incCr: pub.cfg.incCr }}
              from={l.mode === 'mobile' ? (l.minBid ?? l.base) : l.verbal?.amount ? E.nextBid({ inc: pub.cfg.inc, incCr: pub.cfg.incCr }, l.verbal.amount) : l.base} />
          )}
          {vaultSealed && <VaultDoor />}
        </div>
      </div>
    );
  }
  if (l.status === 'settlement') {
    return (
      <div className="text-center">
        <div className={cx(DISPLAY, 'text-[clamp(56px,8vw,160px)] font-bold uppercase leading-none text-live glow-live a-slam')}>Time's up!</div>
        <p className="mt-[2vh] flex items-center justify-center gap-3 text-[clamp(18px,2vw,36px)] text-muted">
          {l.high ? <>Highest bid: <b className="text-fg">{nameOf(pub, l.high.team)}</b> <b className="gold-text">{E.money(l.high.amount)}</b></> : <>Going… going…</>}
          <span className="typing text-gold"><span /><span /><span /></span>
        </p>
      </div>
    );
  }
  if (l.status === 'sold') {
    return (
      <div className="relative text-center">
        <span className="shock" /><span className="shock" style={{ animationDelay: '.15s', ['--sc' as string]: '#22e3ff' }} />
        <div className={cx(DISPLAY, 'gold-text a-slam text-[clamp(80px,13vw,260px)] font-bold leading-none')} style={{ filter: 'drop-shadow(0 0 40px rgba(255,200,61,.5))' }}>SOLD!</div>
        <div className="mt-[2vh] flex flex-wrap items-center justify-center gap-x-[1.5vw] gap-y-2 a-up" style={{ animationDelay: '.35s' }}>
          <span className="text-[clamp(22px,2.6vw,48px)] text-muted">to</span>
          <span className={cx(DISPLAY, 'text-[clamp(34px,4.4vw,90px)] font-bold uppercase leading-none text-fg glow-cyan')}>{nameOf(pub, l.owner)}</span>
          <span className={cx(DISPLAY, 'chip text-[clamp(20px,2.4vw,44px)] text-gold')}>{E.money(l.price ?? 0)}</span>
        </div>
        {l.reward !== null && l.kind !== 'vault' && <p className="mt-[2vh] text-[clamp(16px,1.6vw,30px)] text-muted a-up" style={{ animationDelay: '.55s' }}>🔒 A secret question is on its way to their phone · <b className="text-fg">{l.reward} pts</b> · miss it and it opens to everyone!</p>}
        {l.kind === 'vault' && <div className="mx-auto mt-[2vh] max-w-[40vh]"><VaultDoor /></div>}
      </div>
    );
  }
  if (l.status === 'unsold') {
    return <div className={cx(DISPLAY, 'a-slam text-center text-[clamp(64px,10vw,200px)] font-bold text-muted')}>UNSOLD</div>;
  }
  if (l.status === 'vault' && l.vault) {
    return (
      <div className="grid items-center gap-[3vw] lg:grid-cols-[minmax(0,34vh)_1fr]">
        <VaultDoor open />
        <div>
          <div className="label text-[clamp(12px,1.1vw,20px)]">{nameOf(pub, l.owner)} opened…</div>
          <div className={cx(DISPLAY, 'a-slam text-[clamp(48px,7vw,140px)] font-bold uppercase leading-none')} style={{ color: '#ff4fd8', textShadow: '0 0 40px #ff4fd888' }}>{l.vault.title}</div>
          <p className="mt-2 text-[clamp(20px,2.2vw,40px)]">{l.vault.text}</p>
        </div>
      </div>
    );
  }
  if ((l.status === 'answer' || l.status === 'steal') && pub.q) return <QuestionView pub={pub} />;
  if (l.status === 'results' && pub.res) return <ResultView pub={pub} l={l} />;
  return null;
}

function VaultDoor({ open }: { open?: boolean }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[34vh]">
      <div className="absolute inset-0 grid place-items-center rounded-3xl border-2 border-[#ff4fd8]/50 bg-[radial-gradient(circle,#ff4fd833,transparent_70%)] text-[clamp(50px,8vh,110px)]">🎁</div>
      <div className={cx('vault-door absolute inset-0 grid place-items-center rounded-3xl border-4 border-[#8b5cff]', open && 'animate-vault-open')}>
        <div className="grid aspect-square w-1/2 place-items-center rounded-full border-[6px] border-[#c3b1ff]/70 animate-spin-slow"><div className="h-1/2 w-2 rounded bg-[#c3b1ff]/70" /></div>
      </div>
    </div>
  );
}

/** While teams answer, the projector never shows the question: only the team(s) answering see it on their phone. */
function QuestionView({ pub }: { pub: Pub }) {
  const q = pub.q!;
  const owner = nameOf(pub, q.owner);
  const steal = q.n === 2;
  const tone = steal ? '#ff3b55' : '#22e3ff';
  return (
    <div className="grid items-center gap-[3vw] lg:grid-cols-[auto_1fr]">
      <div className="relative a-pop">
        <Countdown deadline={q.deadline} total={pub.cfg.answerSec} size={Math.min(340, Math.max(150, window.innerHeight * 0.32))} label={steal ? 'STEAL' : 'ANSWER'} />
      </div>
      <div className="min-w-0">
        <div className={cx('chip text-[clamp(13px,1.3vw,24px)] a-right', steal ? 'border-live/60 text-live animate-blink' : 'text-info')}>
          {steal ? '⚡ Open to everyone' : q.elig === 'all' ? '⚡ Every team answers' : '🔒 Secret question'}
        </div>
        {steal ? (
          <h3 className={cx(DISPLAY, 'mt-[1.5vh] font-bold uppercase leading-[.92] a-slam')}><span className="block max-w-full truncate text-[clamp(40px,5vw,100px)] text-live glow-live">{owner}</span><span className="block text-[clamp(30px,3.4vw,68px)]">missed it!</span></h3>
        ) : q.elig === 'owner' ? (
          <h3 className={cx(DISPLAY, 'mt-[1.5vh] font-bold uppercase leading-[.92] a-up')}><span className="cyan-text block max-w-full truncate text-[clamp(40px,5vw,100px)]">{owner}</span><span className="inline-flex items-center gap-[1vw] text-[clamp(30px,3.4vw,68px)]">is answering <span className="typing text-[.5em] text-info"><span /><span /><span /></span></span></h3>
        ) : (
          <h3 className={cx(DISPLAY, 'mt-[1.5vh] text-[clamp(40px,5vw,100px)] font-bold uppercase leading-[.92] cyan-text a-up')}>Answer on your phones</h3>
        )}
        <p className="mt-[1.5vh] text-[clamp(18px,2vw,38px)] text-muted a-up" style={{ animationDelay: '.15s' }}>
          {steal ? <>Every other team can steal it now for <b className="text-fg">{q.reward} pts</b>. Check your phones!</> : q.elig === 'owner' ? <>The question is on their phone only. <b className="text-fg">{q.reward} pts</b> if they crack it in time.</> : <><b className="text-fg">{q.reward} pts</b> for every team that gets it right.</>}
        </p>
        <div className="mt-[3vh] flex flex-wrap items-center gap-[1vw] a-up" style={{ animationDelay: '.25s' }}>
          <div className="tile flex items-center gap-3 px-[1.2vw] py-[1vh]" style={{ boxShadow: `0 0 40px -14px ${tone}` }}>
            <span className="relative grid h-[2.4em] w-[2.4em] place-items-center text-[clamp(16px,1.6vw,30px)]"><span className="ring-pulse" style={{ ['--rc' as string]: tone }} />🔐</span>
            <span><RollNumber value={q.submitted} className={cx(DISPLAY, 'text-[clamp(30px,3.2vw,60px)] font-bold leading-none')} /><span className="ml-2 text-[clamp(14px,1.3vw,24px)] text-muted">{q.submitted === 1 ? 'answer' : 'answers'} locked in</span></span>
          </div>
          <span className="chip text-[clamp(12px,1.1vw,20px)] text-muted">{q.category}</span>
        </div>
        <p className="mt-[2vh] text-[clamp(13px,1.2vw,22px)] text-dim">The question and the answer appear here when the timer ends.</p>
      </div>
    </div>
  );
}

/** Timer over: the question and its answer are revealed together. */
function ResultView({ pub, l }: { pub: Pub; l: PubLot }) {
  const r = pub.res!;
  const q = r.q;
  const owner = nameOf(pub, l.owner);
  const [lit, setLit] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLit(true), 650); return () => clearTimeout(t); }, []);
  return (
    <div className="grid gap-[2.5vw] lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="label text-[clamp(12px,1.1vw,20px)] a-right">The secret question was</div>
        {q && <p className="mt-[.6vh] text-[clamp(20px,2.4vw,46px)] font-semibold leading-tight a-flip">{q.prompt}</p>}
        {q && <div className="a-up" style={{ animationDelay: '.15s' }}><CodeBlock code={q.code} className="mt-[1.2vh] text-[clamp(13px,1.4vw,26px)]" /></div>}
        {q?.image && <img src={q.image} alt="" className="mt-[1.2vh] max-h-[20vh] rounded-2xl" />}
        {q && q.options.length > 0 ? (
          <div className="stagger mt-[1.6vh] grid gap-[.8vw] sm:grid-cols-2">
            {q.options.map((o, i) => {
              const ok = i === r.answerIdx;
              return (
                <div key={i} className={cx('flex items-center gap-[1vw] rounded-2xl border px-[1.1vw] py-[1.1vh] text-[clamp(16px,1.7vw,32px)] font-semibold transition-all duration-700', ok && lit ? 'scale-[1.03] border-ok bg-ok/15 text-ok shadow-[0_0_50px_-6px_rgba(47,213,138,.7)]' : lit ? 'border-line bg-ink/40 text-muted opacity-45' : 'border-line-2 bg-ink/60')}>
                  <span className={cx(DISPLAY, 'grid h-[1.6em] w-[1.6em] shrink-0 place-items-center rounded-lg transition-colors duration-700', ok && lit ? 'bg-ok text-ink' : 'bg-panel-2 text-info')}>{ok && lit ? '✓' : String.fromCharCode(65 + i)}</span>{o}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-[1.6vh]">
            <div className="label text-[clamp(12px,1.1vw,20px)]">Answer</div>
            <div className={cx(DISPLAY, 'a-slam text-[clamp(44px,5.4vw,110px)] font-bold leading-none text-ok glow-ok')} style={{ animationDelay: '.6s' }}>{r.answer}</div>
          </div>
        )}
        {r.explain && <p className="mt-[1.6vh] text-[clamp(14px,1.4vw,26px)] text-muted a-up" style={{ animationDelay: '.7s' }}>💡 {r.explain}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-[1.5vh]">
        {r.ownerCorrect !== null && l.owner !== null && (
          <div className={cx('tile a-slam p-[1.4vw]', r.ownerCorrect ? 'border-ok/60' : 'border-live/60')} style={{ animationDelay: '.8s', boxShadow: `0 0 60px -16px ${r.ownerCorrect ? '#2fd58a' : '#ff3b55'}` }}>
            <div className="text-[clamp(30px,3vw,56px)]">{r.ownerCorrect ? '✅' : '❌'}</div>
            <div className={cx(DISPLAY, 'text-[clamp(26px,3vw,60px)] font-bold uppercase leading-none', r.ownerCorrect ? 'text-ok glow-ok' : 'text-live glow-live')}>{owner}</div>
            <div className="mt-1 text-[clamp(16px,1.6vw,30px)] font-semibold">{r.ownerCorrect ? 'cracked it!' : 'missed it'}</div>
          </div>
        )}
        <div className="label text-[clamp(12px,1.1vw,20px)] a-up" style={{ animationDelay: '.95s' }}>{r.correct} of {r.submitted} {r.submitted === 1 ? 'answer' : 'answers'} correct</div>
        <div className="flex flex-wrap gap-[.6vw]">
          {r.scores.length === 0 && <p className="text-[clamp(18px,2vw,36px)] text-muted a-up" style={{ animationDelay: '1s' }}>Nobody scored this time. 😬</p>}
          {r.scores.slice(0, 40).map((x, i) => (
            <span key={x.team + x.role} className="a-pop tile border-ok/40 px-[.9vw] py-[.7vh] text-[clamp(14px,1.4vw,26px)] font-bold" style={{ animationDelay: `${1 + Math.min(i, 20) * 0.05}s`, boxShadow: '0 0 30px -12px #2fd58a' }}>{nameOf(pub, x.team)} <span className="text-ok">+{x.pts}</span>{x.role === 'owner' && <span className="text-gold"> ★</span>}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- leaderboard
/** Rows slide to their new place when the ranking changes (FLIP animation). */
function MiniBoard({ rows, big }: { rows: PubRow[] | null; big?: boolean }) {
  const refs = useRef(new Map<number, HTMLDivElement>());
  const pos = useRef(new Map<number, number>());
  const ranks = useRef(new Map<number, number>());
  const pts = useRef(new Map<number, number>());
  const moved = new Map<number, number>();
  const gained = new Map<number, number>();
  if (rows) for (const r of rows) {
    const p = ranks.current.get(r.team); if (p && p !== r.rank) moved.set(r.team, p - r.rank);
    const q = pts.current.get(r.team); if (q !== undefined && q !== r.points) gained.set(r.team, r.points - q);
  }
  useLayoutEffect(() => {
    if (!rows) return;
    const next = new Map<number, number>();
    refs.current.forEach((el, team) => {
      const top = el.getBoundingClientRect().top;
      next.set(team, top);
      const before = pos.current.get(team);
      if (before !== undefined && Math.abs(before - top) > 2) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,.9,.25,1)' });
      }
    });
    pos.current = next;
    ranks.current = new Map(rows.map((r) => [r.team, r.rank]));
    pts.current = new Map(rows.map((r) => [r.team, r.points]));
  }, [rows]);
  if (!rows) return <div className="panel grid flex-1 place-items-center p-6 text-center text-muted">Leaderboard is hidden right now. 🤫</div>;
  const show = rows.slice(0, big ? 12 : 10);
  const top = Math.max(1, rows[0]?.points ?? 1);
  return (
    <div className="panel flex min-h-0 flex-1 flex-col p-[1.4vw] a-up">
      <div className="mb-[1.2vh] flex items-center justify-between"><span className="label text-[clamp(11px,1vw,17px)]">🏆 Leaderboard</span><span className="label text-[clamp(10px,.85vw,14px)]">points</span></div>
      <div className="flex min-h-0 flex-col gap-[.7vh]">
        {show.map((r) => {
          const d = moved.get(r.team) ?? 0;
          const g = gained.get(r.team) ?? 0;
          return (
            <div key={r.team} ref={(el) => { if (el) refs.current.set(r.team, el); else refs.current.delete(r.team); }}
              className={cx('relative grid grid-cols-[2.2em_1fr_auto] items-center gap-[.8vw] overflow-hidden rounded-xl border px-[.8vw] py-[.8vh] text-[clamp(14px,1.3vw,26px)]', r.rank === 1 ? 'border-gold/50 bg-gold/10' : r.rank <= 3 ? 'border-info/30 bg-info/5' : 'border-transparent bg-panel-2/50')}>
              <span className="absolute inset-y-0 left-0 bg-gradient-to-r from-info/15 to-transparent transition-[width] duration-1000" style={{ width: `${Math.max(0, r.points) / top * 100}%` }} />
              <span className={cx(DISPLAY, 'relative font-bold num', r.rank === 1 ? 'text-gold glow-gold' : 'text-muted')}>{r.rank === 1 ? '👑' : `#${r.rank}`}</span>
              <span className="relative min-w-0 truncate font-semibold"><span className="text-dim num">T{r.team}</span> {r.name}{d > 0 && <span className="ml-2 text-[.8em] text-ok a-pop inline-block">▲{d}</span>}</span>
              <span className="relative text-right">
                {g > 0 && <span key={r.points} className="mr-2 inline-block text-[.75em] font-bold text-ok a-pop">+{g}</span>}
                <RollNumber value={r.points} className={cx(DISPLAY, 'font-bold')} /><span className="ml-1 text-[.7em] text-muted">pts</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Between({ pub }: { pub: Pub }) {
  return (
    <div className="grid min-h-0 flex-1 gap-[2vw] xl:grid-cols-[minmax(0,1fr)_minmax(340px,32vw)]">
      <section className="panel hero-border flex flex-col justify-center overflow-hidden p-[3vw] a-up">
        <div className="chip w-fit text-[clamp(11px,1vw,18px)] text-info">{pub.practice ? 'Practice auction · dummy money' : '● Live auction'}</div>
        <h2 className={cx(DISPLAY, 'glitch mt-[2vh] text-[clamp(48px,7vw,140px)] font-bold uppercase leading-[.88]')} data-text="Next question incoming"><span className="cyan-text">Next question</span><br />incoming</h2>
        <div className="mt-[2vh] flex items-center gap-3 text-[clamp(18px,2vw,36px)] text-muted"><span className="typing text-info"><span /><span /><span /></span>Get your paddles ready</div>
        <p className="mt-2 max-w-[60ch] text-[clamp(15px,1.5vw,26px)] text-dim">Win the auction, get a secret question, 10 seconds to crack it. Miss it and every other team gets a shot. Only points count.</p>
        {pub.history.length > 0 && (
          <div className="mt-[4vh]">
            <div className="label mb-[1vh] text-[clamp(11px,1vw,17px)]">Recent lots</div>
            <div className="stagger flex flex-col gap-[.7vh]">
              {pub.history.slice(0, 5).map((h, i) => (
                <div key={i} className="tile flex items-center gap-[1vw] px-[1vw] py-[.8vh] text-[clamp(14px,1.35vw,26px)]">
                  <span className={cx(DISPLAY, 'w-[5.5em] font-bold text-info')}>{h.label}</span>
                  <span className="min-w-0 flex-1 truncate">{h.title}</span>
                  {h.team ? <><span className="max-w-[12em] truncate text-muted">{nameOf(pub, h.team)}</span><span className="num font-bold text-gold">{E.money(h.price ?? 0)}</span></> : <span className="text-dim">{h.status === 'skipped' ? 'skipped' : 'unsold'}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      <MiniBoard rows={pub.board} big />
    </div>
  );
}

// ------------------------------------------------------------------------------------------- final
function Final({ pub }: { pub: Pub }) {
  const f = pub.final!;
  const rows = f.rows;
  const at = (rank: number) => rows.find((r) => r.rank === rank);
  if (f.step === 0) {
    return (
      <div className="relative grid flex-1 place-items-center text-center">
        <span className="beam" style={{ left: '20%', ['--r' as string]: '-18deg' }} /><span className="beam" style={{ right: '20%', ['--r' as string]: '18deg', animationDelay: '-2s' }} />
        <div className="relative">
          <div className="label text-[clamp(14px,1.4vw,24px)] a-up">The auction is over</div>
          <div className={cx(DISPLAY, 'glitch mt-2 text-[clamp(56px,9vw,180px)] font-bold uppercase leading-none cyan-text a-slam')} data-text="Final results">Final results</div>
          <p className="mt-4 flex items-center justify-center gap-3 text-[clamp(18px,2vw,36px)] text-muted a-up" style={{ animationDelay: '.4s' }}>Ranked on points only <span className="typing text-gold"><span /><span /><span /></span></p>
        </div>
      </div>
    );
  }
  const place = (rank: number, label: string, emoji: string, h: string, show: boolean, color: string) => {
    const r = at(rank);
    return (
      <div className="relative flex flex-col items-center justify-end">
        {show && r && (
          <div className="relative z-10 mb-[1.5vh] text-center a-slam">
            <div className="a-float text-[clamp(36px,4.5vw,90px)]">{emoji}</div>
            <div className="label text-[clamp(11px,1vw,18px)]" style={{ color }}>{label}</div>
            <div className={cx(DISPLAY, 'text-[clamp(30px,4vw,84px)] font-bold uppercase leading-none')} style={{ color: rank === 1 ? '#ffc83d' : undefined, textShadow: `0 0 30px ${color}88` }}>{r.name}</div>
            <div className="label mt-1 text-[clamp(11px,1vw,18px)]">Team {r.team}</div>
            {r.members.length > 0 && <div className="mt-1 text-[clamp(12px,1.1vw,20px)] text-muted">{r.members.join(' · ')}</div>}
            <div className={cx(DISPLAY, 'mt-1 text-[clamp(24px,2.8vw,54px)] font-bold')}><RollNumber value={r.points} ms={1400} /> <span className="text-[.55em] text-muted">pts</span></div>
            <div className="text-[clamp(11px,1vw,18px)] text-dim num">{r.correct} correct {r.correct === 1 ? 'answer' : 'answers'}</div>
          </div>
        )}
        {show && <span className="beam" style={{ left: '50%', marginLeft: '-9vw', ['--r' as string]: '0deg', background: `linear-gradient(to top, ${color}55, transparent 70%)` }} />}
        <div className={cx('relative w-full rounded-t-3xl border border-b-0', show && 'bar-rise')} style={{ height: h, borderColor: `${color}88`, background: `linear-gradient(to top, ${color}10, ${color}40)`, boxShadow: show ? `0 0 80px -20px ${color}` : undefined, opacity: show ? 1 : 0.25 }}>
          <div className={cx(DISPLAY, 'pt-[1.5vh] text-center text-[clamp(40px,5vw,110px)] font-bold')} style={{ color: `${color}cc` }}>{rank}</div>
        </div>
      </div>
    );
  };
  return (
    <div className="flex flex-1 flex-col">
      <div className="grid flex-1 grid-cols-3 items-end gap-[2vw] px-[4vw]">
        {place(2, 'Runner-up', '🥈', '22vh', f.step >= 2, '#22e3ff')}
        {place(1, 'Champions', '🏆', '32vh', f.step >= 3, '#ffc83d')}
        {place(3, 'Third place', '🥉', '14vh', f.step >= 1, '#ff4fd8')}
      </div>
      {f.step >= 3 && rows.length > 3 && (
        <div className="stagger mt-[2vh] flex flex-wrap justify-center gap-[.6vw]">
          {rows.slice(3, 15).map((r) => <span key={r.team} className="chip text-[clamp(12px,1.1vw,20px)] normal-case tracking-normal">#{r.rank} {r.name} · <b className="num">{r.points}</b></span>)}
        </div>
      )}
    </div>
  );
}

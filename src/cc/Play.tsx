// Team phone: register (team name, members, PIN) → team selfie → access pass, then bid and answer.
// One phone per team. Questions arrive privately: only a team that may answer sees the question.
import { useEffect, useMemo, useState } from 'react';
import type { Priv, Pub, PubLot } from './types';
import { normPriv, normPub } from './types';
import { ccConfigured, listen, newMemKey, P, placeBid, registerNext, rejoin, setOnline, signIn, startServerClock, submitAnswer, useConnected } from './fb';
import * as E from './engine';
import { Backdrop, BidLadder, buzz, CodeBlock, Countdown, DiffChip, RollNumber, useLeft } from './ui';
import { confetti, ConfettiLayer } from '../components/Confetti';
import { MemoriesPanel, PassCard, QuestionList, SelfieStep, ShareQR, Steps, useMem } from './Keepsakes';
import { Btn, cx } from '../components/ui';

interface Me { team: number; pin: string; mk?: string; seenPass?: boolean; name?: string; members?: string[] }
const KEY = (code: string) => `cc:play:${code}`;
const loadMe = (code: string): Me | null => { try { return JSON.parse(localStorage.getItem(KEY(code)) || 'null') as Me | null; } catch { return null; } };
const saveMe = (code: string, me: Me | null) => { try { if (me) localStorage.setItem(KEY(code), JSON.stringify(me)); else localStorage.removeItem(KEY(code)); } catch { /* private mode */ } };
const ANS = (code: string, win: string) => `cc:ans:${code}:${win}`;

export function Play({ code }: { code: string }) {
  const [pub, setPub] = useState<Pub | null | undefined>(undefined);
  const [me, setMeRaw] = useState<Me | null>(() => loadMe(code));
  const setMe = (m: Me | null) => { saveMe(code, m); setMeRaw(m); };
  const [sess, setSess] = useState<'checking' | 'ok' | 'lost'>('checking');
  const [priv, setPriv] = useState<Priv | null>(null);
  const [sheet, setSheet] = useState(false);
  const connected = useConnected();
  const mk = me?.mk ?? priv?.mk ?? null;
  const mem = useMem(code, mk);

  useEffect(() => {
    if (!ccConfigured) return;
    let off: (() => void) | undefined, alive = true;
    void (async () => {
      await signIn().catch(() => {});
      void startServerClock();
      const o = await listen<Pub>(P(code, 'pub'), (v) => setPub(normPub(v)), () => setPub(null));
      if (alive) off = o; else o();
    })();
    return () => { alive = false; off?.(); };
  }, [code]);

  // Our session: readable only while this phone holds it. Losing read access = another phone took over.
  const team = me?.team;
  useEffect(() => {
    if (!team) return;
    setSess('checking');
    let offS: (() => void) | undefined, offP: (() => void) | undefined, alive = true;
    void (async () => {
      const uid = await signIn().catch(() => null);
      const s1 = await listen<{ uid: string }>(P(code, `sess/${team}`), (v) => setSess(v && v.uid === uid ? 'ok' : 'lost'), () => setSess('lost'));
      const s2 = await listen<Priv>(P(code, `priv/${team}`), (v) => setPriv(normPriv(v)), () => setPriv(null));
      if (alive) { offS = s1; offP = s2; } else { s1(); s2(); }
    })();
    return () => { alive = false; offS?.(); offP?.(); };
  }, [code, team]);
  useEffect(() => { if (team && sess === 'ok' && connected) void setOnline(code, team); }, [code, team, sess, connected]);

  if (!ccConfigured) return <Shell><Msg>This site isn't connected to Firebase yet. Ask the host.</Msg></Shell>;
  if (pub === undefined) return <Shell><Msg>Connecting…</Msg></Shell>;
  if (pub === null) return <Shell><Msg>No event with code <b className="text-info">{code}</b>. Check the code on the big screen.</Msg></Shell>;

  if (!me) return <Shell pub={pub}><Join code={code} pub={pub} onIn={setMe} /></Shell>;

  if (sess === 'lost') {
    return (
      <Shell pub={pub}>
        <div className="panel p-5 text-center">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold uppercase">Team {me.team} is on another phone</h2>
          <p className="mt-2 text-muted">Only one phone per team can play. Take over if this is now your team's phone. The other phone will be signed out.</p>
          <TakeOver code={code} me={me} onDone={() => setSess('checking')} onForget={() => setMe(null)} />
        </div>
      </Shell>
    );
  }

  // Registration step 2 + 3: selfie, then the access pass (only right after registering on this phone).
  const prof = mem?.prof ?? (priv || me.name ? { team: me.team, name: priv?.name ?? me.name ?? '', members: priv?.members ?? me.members ?? [], college: '', event: pub.name, date: pub.date || new Date().toISOString().slice(0, 10), code } : null);
  if (mk && mem !== undefined && !mem?.selfie && pub.stage !== 'final' && (priv || me.name)) {
    return <Shell pub={pub} me={me} priv={priv} connected={connected}><SelfieStep code={code} team={me.team} mk={mk} name={priv?.name ?? me.name ?? ''} members={priv?.members ?? me.members ?? []} onDone={() => setMe({ ...me, mk, seenPass: false })} /></Shell>;
  }
  if (mk && mem?.selfie && me.seenPass === false && prof) {
    return (
      <Shell pub={pub} me={me} priv={priv} connected={connected}>
        <div className="flex flex-col items-center gap-4">
          <Steps at={3} />
          <h1 className="text-center font-[family-name:var(--font-display)] text-4xl font-bold uppercase leading-none">Access granted ✅</h1>
          <PassCard prof={prof} selfie={mem.selfie} />
          <ShareQR code={code} mk={mk} />
          <Btn variant="primary" size="xl" className="w-full max-w-sm" onClick={() => setMe({ ...me, mk, seenPass: true })}>ENTER THE ARENA ▶</Btn>
        </div>
      </Shell>
    );
  }

  return (
    <Shell pub={pub} me={me} priv={priv} connected={connected} onPass={mk && prof ? () => setSheet(true) : undefined}>
      <Arena code={code} pub={pub} me={me} priv={priv} />
      {pub.stage === 'final' && mk && mem?.data?.ready && mem.prof && (
        <div className="mt-4 flex flex-col gap-4"><MemoriesPanel code={code} mk={mk} m={mem} shareable /><QuestionList m={mem} /></div>
      )}
      {sheet && mk && prof && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-ink/95 p-4 backdrop-blur" role="dialog" aria-label="Your access pass">
          <div className="mx-auto flex max-w-sm flex-col items-center gap-3 pb-10">
            <button className="self-end rounded-lg border border-line-2 px-3 py-1.5 text-sm" onClick={() => setSheet(false)}>Close ✕</button>
            <PassCard prof={prof} selfie={mem?.selfie} />
            <ShareQR code={code} mk={mk} />
          </div>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children, pub, me, priv, connected = true, onPass }: { children: React.ReactNode; pub?: Pub; me?: Me; priv?: Priv | null; connected?: boolean; onPass?: () => void }) {
  return (
    <div className="theme-cc relative min-h-[100dvh] pb-[env(safe-area-inset-bottom)]">
      <Backdrop lite dots={10} />
      <ConfettiLayer />
      <header className="glass sticky top-0 z-40 border-b border-white/5" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2">
          {me ? (
            <>
              <span className="grid h-11 min-w-11 place-items-center rounded-xl border border-info/60 bg-gradient-to-br from-info/25 to-violet/25 px-2 font-[family-name:var(--font-display)] text-xl font-bold text-info shadow-[0_0_20px_-6px_#22e3ff] num">T{me.team}</span>
              <div className="min-w-0 leading-tight">
                <div className="truncate font-[family-name:var(--font-display)] text-lg font-bold uppercase">{priv?.name ?? `Team ${me.team}`}</div>
                <div className="truncate text-xs text-muted num">{priv ? <><b className="text-gold"><RollNumber value={priv.purse} format={E.money} /></b> · <b className="text-fg"><RollNumber value={priv.points} /> pts</b></> : ''}{pub ? ` · ${pub.stage === 'registration' ? 'waiting to start' : pub.stage === 'final' ? 'final results' : pub.practice ? 'practice' : 'live'}` : ''}</div>
              </div>
              {onPass && <button onClick={onPass} className="ml-auto rounded-lg border border-gold/50 bg-gold/10 px-2.5 py-1.5 text-xs font-bold text-gold" aria-label="Show our access pass">🎫 Pass</button>}
            </>
          ) : (
            <div className="font-[family-name:var(--font-display)] text-lg font-bold uppercase"><span className="cyan-text">Code</span> <span className="text-gold">&amp;</span> <span className="cyan-text">Chaos</span></div>
          )}
          <span className={cx('flex items-center gap-1.5 text-xs', !onPass && 'ml-auto', connected ? 'text-ok' : 'text-live')}><span className={cx('h-2.5 w-2.5 rounded-full', connected ? 'bg-ok' : 'bg-live animate-blink')} />{connected ? 'Live' : 'Offline'}</span>
        </div>
      </header>
      <main className="relative z-10 mx-auto max-w-xl px-4 py-4">{children}</main>
    </div>
  );
}
const Msg = ({ children }: { children: React.ReactNode }) => <div className="panel a-up p-6 text-center text-lg text-muted">{children}</div>;

// ------------------------------------------------------------------------------------------- join
function Join({ code, pub, onIn }: { code: string; pub: Pub; onIn: (m: Me) => void }) {
  const [mode, setMode] = useState<'new' | 'back'>(pub.regOpen ? 'new' : 'back');
  const [team, setTeam] = useState('');
  const [tname, setTname] = useState('');
  const [names, setNames] = useState(['', '', '', '']);
  const [college, setCollege] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [reg, setReg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const free = pub.allowed.filter((n) => !pub.registered.includes(n));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (mode === 'new') {
      const m = names.map((x) => x.trim().replace(/\s+/g, ' '));
      const tn = tname.trim().replace(/\s+/g, ' ');
      if (tn.length < 2) return setErr('Give your team a name (at least 2 characters).');
      if (m.some((x) => !x)) return setErr('Type all four team members\' names.');
      if (!/^\d{4,6}$/.test(pin)) return setErr('PIN must be 4 to 6 digits.');
      if (pin !== pin2) return setErr('The two PINs don\'t match.');
      if (pub.needCode && !reg.trim()) return setErr('Enter the registration code shown by the host.');
      if (!free.length) return setErr('All team slots are taken. Ask the host to add more teams.');
      setBusy(true);
      try {
        const mk = newMemKey();
        const { r, team: no } = await registerNext(code, free, { name: tn, members: m, college: college.trim().slice(0, 80), pin, regCode: reg.trim(), mk });
        if (r === 'ok' && no) onIn({ team: no, pin, mk, seenPass: false, name: tn, members: m });
        else setErr(r === 'offline' ? 'No connection. Check your internet and try again.' : !pub.regOpen ? 'Registration is closed. Ask the host.' : pub.needCode ? 'Registration code is wrong. Check it and try again.' : 'Could not register right now. Try again.');
      } finally { setBusy(false); }
    } else {
      const no = Number(team);
      if (!pub.allowed.includes(no)) return setErr(`Team ${team || '?'} isn't in this event.`);
      if (!/^\d{4,6}$/.test(pin)) return setErr('PIN must be 4 to 6 digits.');
      setBusy(true);
      try {
        const r = await rejoin(code, no, pin);
        if (r === 'ok') onIn({ team: no, pin, seenPass: true });
        else setErr(r === 'offline' ? 'No connection. Try again.' : 'Wrong team number or PIN. Ask the host if you forgot the PIN.');
      } finally { setBusy(false); }
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {mode === 'new' && <Steps at={1} />}
      <div>
        <p className="label">{pub.name} · event {code}</p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-4xl font-bold uppercase leading-none a-up">{mode === 'new' ? <>Register your <span className="cyan-text">team</span></> : <>Sign back <span className="cyan-text">in</span></>}</h1>
        <p className="mt-2 text-sm text-muted">{mode === 'new' ? 'One phone per team. Keep this phone: you bid and answer on it.' : 'Use your team number and the PIN you chose when you registered.'}</p>
      </div>
      {mode === 'new' && !pub.regOpen && <p className="rounded-lg bg-warn/10 px-3 py-2 text-sm text-warn">Registration is closed. Ask the host to reopen it.</p>}
      <form className="stagger flex flex-col gap-4" onSubmit={submit}>
        {mode === 'new' ? (
          <>
            <label className="block"><span className="label">Team name</span>
              <input id="p-tname" className="field mt-1 !h-14 text-xl font-semibold" maxLength={32} autoCapitalize="words" autoComplete="off" placeholder="e.g. The Null Pointers" value={tname} onChange={(e) => setTname(e.target.value)} /></label>
            <fieldset className="grid gap-2">
              <legend className="label mb-1">Team members (all four)</legend>
              {names.map((n, i) => <input key={i} id={`p-name-${i}`} className="field" maxLength={40} autoCapitalize="words" autoComplete={i === 0 ? 'name' : 'off'} placeholder={i === 0 ? 'Your name' : `Teammate ${i}`} value={n} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />)}
              <span className="text-xs text-dim">These names go on your access pass and your memories.</span>
            </fieldset>
            <label className="block"><span className="label">College <span className="normal-case tracking-normal text-dim">(optional)</span></span>
              <input id="p-college" className="field mt-1" maxLength={80} autoCapitalize="words" value={college} onChange={(e) => setCollege(e.target.value)} /></label>
          </>
        ) : (
          <label className="block"><span className="label">Team number</span>
            <input id="p-team" className="field mt-1 !h-16 text-center font-[family-name:var(--font-display)] text-4xl font-bold num" inputMode="numeric" autoComplete="off" value={team} onChange={(e) => setTeam(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label>
        )}
        <div className={cx('grid gap-2', mode === 'new' && 'grid-cols-2')}>
          <label className="block"><span className="label">{mode === 'new' ? 'Make up a team PIN' : 'Team PIN'}</span>
            <input id="p-pin" className="field mt-1 text-center font-[family-name:var(--font-display)] text-2xl tracking-[.3em] num" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
          </label>
          {mode === 'new' && (
            <label className="block"><span className="label">PIN again</span>
              <input id="p-pin2" className="field mt-1 text-center font-[family-name:var(--font-display)] text-2xl tracking-[.3em] num" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} />
            </label>
          )}
        </div>
        {mode === 'new' && pin2.length >= 4 && pin !== pin2 && <p className="text-sm text-warn">The two PINs don't match.</p>}
        {mode === 'new' && pub.needCode && (
          <label className="block"><span className="label">Registration code (from the host)</span><input id="p-reg" className="field mt-1" autoCapitalize="characters" value={reg} onChange={(e) => setReg(e.target.value)} /></label>
        )}
        {mode === 'new' && <p className="text-xs text-dim">4–6 digits. You only need it to sign in again on another phone. Your team number is given to you automatically.</p>}
        {err && <p role="alert" className="rounded-lg bg-live/10 px-3 py-2 text-sm text-live">{err}</p>}
        <Btn variant="primary" size="xl" disabled={busy || (mode === 'new' && !pub.regOpen)}>{busy ? 'Please wait…' : mode === 'new' ? 'NEXT: TEAM SELFIE ▶' : 'SIGN IN'}</Btn>
      </form>
      <button className="text-sm text-muted underline underline-offset-4" onClick={() => { setMode(mode === 'new' ? 'back' : 'new'); setErr(''); }}>
        {mode === 'new' ? 'Already registered? Sign in with your team number and PIN' : 'New team? Register instead'}
      </button>
    </div>
  );
}

function TakeOver({ code, me, onDone, onForget }: { code: string; me: Me; onDone: () => void; onForget: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="mt-4 flex flex-col gap-2">
      <Btn variant="primary" size="lg" disabled={busy} onClick={async () => { setBusy(true); setErr(''); const r = await rejoin(code, me.team, me.pin); setBusy(false); if (r === 'ok') onDone(); else setErr(r === 'offline' ? 'No connection.' : 'The PIN has changed. Sign in again with the new PIN.'); }}>Use this phone for Team {me.team}</Btn>
      <Btn variant="ghost" onClick={onForget}>Sign in as a different team</Btn>
      {err && <p className="text-sm text-live">{err}</p>}
    </div>
  );
}

// ------------------------------------------------------------------------------------------- arena
function Arena({ code, pub, me, priv }: { code: string; pub: Pub; me: Me; priv: Priv | null }) {
  const l = pub.lot;
  if (pub.stage === 'registration') {
    return (
      <div className="panel hero-border a-pop p-6 text-center">
        <div className="a-float text-6xl">🎟️</div>
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-bold uppercase">You're in, {priv?.name ?? `Team ${me.team}`}!</h2>
        <p className="mt-1 text-sm text-info">You are <b>Team {me.team}</b></p>
        {priv && <p className="mt-2 text-muted">{priv.members.join(' · ')}</p>}
        <p className="mt-4 flex items-center justify-center gap-2 text-lg">Keep this page open. The game starts soon <span className="typing text-info"><span /><span /><span /></span></p>
        <p className="mt-1 text-sm text-dim">{pub.registered.length} teams registered</p>
      </div>
    );
  }
  if (pub.stage === 'final' && pub.final) return <FinalPhone pub={pub} me={me} />;
  return (
    <div className="flex flex-col gap-4">
      {l && !['done', 'skipped'].includes(l.status) ? <LotPhone code={code} pub={pub} l={l} me={me} priv={priv} /> : (
        <div className="panel a-up p-6 text-center">
          <span className="chip text-info">{pub.practice ? 'Practice' : '● Live auction'}</span>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold uppercase">Next question <span className="cyan-text">incoming</span></h2>
          <p className="mt-2 flex items-center justify-center gap-2 text-muted">Watch the big screen <span className="typing text-info"><span /><span /><span /></span></p>
        </div>
      )}
      <MyTeam pub={pub} priv={priv} />
    </div>
  );
}

function LotPhone({ code, pub, l, me, priv }: { code: string; pub: Pub; l: PubLot; me: Me; priv: Priv | null }) {
  const mine = l.owner === me.team;
  // Haptics + confetti for the big moments on this team's phone.
  const myPts = pub.res && l.status === 'results' ? pub.res.scores.filter((x) => x.team === me.team).reduce((a, x) => a + x.pts, 0) : 0;
  useEffect(() => {
    if (l.status === 'sold' && mine) { buzz([60, 40, 120]); confetti(['#ffc83d', '#22e3ff', '#ffffff'], 120, 'top'); }
    else if (l.status === 'answer' || l.status === 'steal') buzz(40);
    else if (l.status === 'results' && myPts > 0) { buzz([40, 30, 40, 30, 160]); confetti(['#2fd58a', '#22e3ff', '#ffc83d'], 140, 'center'); }
    else if (l.status === 'auction') buzz(20);
  }, [l.status, l.id, mine, myPts]);
  const tone = l.status === 'results' ? (myPts > 0 ? '#2fd58a' : '#8b5cff') : l.status === 'sold' && mine ? '#ffc83d' : l.status === 'steal' ? '#ff3b55' : '#22e3ff';
  return (
    <div key={l.id} className="panel hero-border a-up overflow-hidden" style={{ ['--hb1' as string]: tone }}>
      <div className="border-b border-line p-4">
        <div className="flex items-center gap-2">{l.difficulty && <DiffChip d={l.difficulty} />}{l.practice && <span className="text-xs font-bold text-muted">PRACTICE · dummy money</span>}</div>
        <h2 className="a-flip mt-1 font-[family-name:var(--font-display)] text-2xl font-bold uppercase leading-tight"><span className="text-info">{l.label}</span> · {l.kind === 'vault' ? `Mystery vault ${l.seq}` : l.title}</h2>
        <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
          {l.kind !== 'jackpot' && l.kind !== 'crowd' && <span>Base <b className="text-gold">{E.money(l.base)}</b></span>}
          <span>Reward <b className="text-fg">{l.reward === null ? 'hidden' : `${l.reward} pts`}</b></span>
        </div>
      </div>
      <div key={`${l.status}|${pub.q?.win ?? ''}`} className="a-up p-4">
        {l.status === 'auction' && (l.mode === 'mobile' ? <BidPad code={code} pub={pub} l={l} me={me} priv={priv} /> : (
          <div>
            <div className="flex items-center gap-4">
              <Countdown deadline={l.deadline} total={pub.cfg.auctionSec} size={96} />
              <div><p className="text-xl font-bold text-info glow-cyan"><span className="inline-block a-wiggle" style={{ animationIterationCount: 'infinite', animationDuration: '1.4s' }}>✋</span> Bid out loud</p><p className="text-sm text-muted">Raise your paddle. The host records the winner. You have {priv ? E.money(priv.purse) : '—'}.</p></div>
            </div>
            {l.verbal?.amount ? <p className="mt-3 text-center text-sm">Current bid: <b className="text-gold">{E.money(l.verbal.amount)}</b>{l.verbal.team ? <> by <b>{pub.names[String(l.verbal.team)] ?? `Team ${l.verbal.team}`}</b></> : null}</p> : null}
            <BidLadder className="mt-3 rounded-xl bg-ink/40 p-3" grid={{ inc: pub.cfg.inc, incCr: pub.cfg.incCr ?? 25 }} n={5}
              from={l.verbal?.amount ? E.nextBid({ inc: pub.cfg.inc, incCr: pub.cfg.incCr ?? 25 }, l.verbal.amount) : l.base} />
          </div>
        ))}
        {l.status === 'settlement' && <p className="flex items-center justify-center gap-2 text-center text-lg font-semibold"><span className="a-slam inline-block">⏰</span> Time's up. Confirming the sale <span className="typing text-gold"><span /><span /><span /></span></p>}
        {l.status === 'sold' && (
          <div className="text-center">
            <div className={cx('font-[family-name:var(--font-display)] text-4xl font-bold uppercase', mine ? 'gold-text a-slam' : 'text-fg a-pop')}>{mine ? 'You won it! 🔨' : `Sold to ${pub.names[String(l.owner)] ?? `Team ${l.owner}`}`}</div>
            <p className="mt-1 text-muted">for {E.money(l.price ?? 0)}</p>
            {mine && l.kind !== 'vault' && <p className="mt-2 text-sm">Get ready: the question is coming, and only your team can answer it first. You'll have 10 seconds.</p>}
            {!mine && <p className="mt-2 text-sm text-muted">If Team {l.owner} gets it wrong, the question opens to everyone. Stay ready!</p>}
          </div>
        )}
        {l.status === 'unsold' && <p className="text-center font-[family-name:var(--font-display)] text-3xl font-bold text-muted">UNSOLD</p>}
        {l.status === 'vault' && l.vault && (
          <div className="text-center">
            <p className="label">Team {l.owner} opened</p>
            <div className="font-[family-name:var(--font-display)] text-3xl font-bold uppercase animate-zoom-in" style={{ color: '#ff4fd8' }}>{l.vault.title}</div>
            <p className="mt-1">{l.vault.text}</p>
          </div>
        )}
        {(l.status === 'answer' || l.status === 'steal') && pub.q && <AnswerPad key={pub.q.win} code={code} pub={pub} me={me} priv={priv} />}
        {l.status === 'results' && pub.res && <ResultPhone pub={pub} l={l} me={me} priv={priv} />}
      </div>
    </div>
  );
}

function BidPad({ code, pub, l, me, priv }: { code: string; pub: Pub; l: PubLot; me: Me; priv: Priv | null }) {
  const [pick, setPick] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ t: string; ok: boolean } | null>(null);
  const left = useLeft(l.deadline);
  const grid = { inc: pub.cfg.inc, incCr: pub.cfg.incCr ?? 25 };
  const min = l.minBid ?? l.base;
  const purse = priv?.purse ?? 0;
  const leading = l.high?.team === me.team;
  const quick = useMemo(() => [min, E.bidSteps(grid, min, 1), E.bidSteps(grid, min, 2), E.bidSteps(grid, min, 4)], [min, grid.inc, grid.incCr]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pick !== null && pick < min) setPick(null); }, [min, pick]);
  const valid = (a: number) => a >= min && a <= purse && E.onBidGrid(grid, a, l.base);
  const customLakh = E.parsePrice(custom, 'L') ?? -1;
  const send = async () => {
    if (pick === null) return;
    setBusy(true);
    const r = await placeBid(code, l.id, me.team, pick);
    setBusy(false);
    setPick(null); setCustom('');
    setNote(r === 'ok' ? { t: `Bid sent: ${E.money(pick)}`, ok: true } : r === 'offline' ? { t: 'No connection. Bid not sent.', ok: false } : { t: 'Bid rejected: someone bid higher or time ran out.', ok: false });
  };
  return (
    <div>
      <div className="flex items-center gap-4">
        <Countdown deadline={l.deadline} total={pub.cfg.auctionSec} size={96} />
        <div className="min-w-0">
          <div className="label">Highest bid</div>
          {l.high ? <div key={l.high.amount} className={cx('font-[family-name:var(--font-display)] text-3xl font-bold num animate-bid-pop', leading ? 'text-ok' : 'gold-text')}>{E.money(l.high.amount)} <span className="text-base">{leading ? '· YOU' : `· T${l.high.team}`}</span></div> : <div className="text-xl text-muted">No bids yet</div>}
          <div className="text-xs text-muted">Your purse {E.money(purse)}</div>
        </div>
      </div>
      {left > 0 && <BidLadder className="mt-3 rounded-xl bg-ink/40 p-3" grid={grid} from={min} n={5} />}
      {left > 0 && !leading && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {quick.map((a, i) => (
              <button key={i} disabled={!valid(a)} onClick={() => { setPick(a); buzz(10); }} className={cx('opt-btn tile px-3 py-3 font-[family-name:var(--font-display)] text-xl font-bold num disabled:opacity-30', pick === a ? 'border-gold bg-gold/20 text-gold shadow-[0_0_24px_-6px_#ffc83d]' : '')}>
                {i === 0 ? (l.high ? 'Min' : 'Opening') : `+${E.money(a - min)}`}<span className="block text-sm font-normal text-muted">{E.money(a)}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input id="p-custom" className="field num" inputMode="decimal" placeholder="Your amount: e.g. 45 (lakh) or 1.25 (Cr)" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d.a-zA-Z ]/g, ''))} />
            <Btn variant="subtle" disabled={!custom || !valid(customLakh)} onClick={() => setPick(customLakh)}>Set</Btn>
          </div>
          {custom && valid(customLakh) && <p className="mt-1 text-xs text-ok">= {E.money(customLakh)}</p>}
          {custom && !valid(customLakh) && <p className="mt-1 text-xs text-warn">{customLakh < 0 ? 'Type a number, e.g. 45 (lakh) or 1.25 (Cr).' : customLakh > purse ? 'More than your purse.' : customLakh < min ? `At least ${E.money(min)}.` : `Use ${E.stepText(grid)}.`}</p>}
          <Btn variant="gold" size="xl" className="mt-3 w-full" disabled={pick === null || busy || !valid(pick)} onClick={send}>{pick === null ? 'Choose an amount' : `CONFIRM BID ${E.money(pick)}`}</Btn>
        </>
      )}
      {leading && left > 0 && <p className="mt-4 rounded-xl bg-ok/10 px-3 py-3 text-center font-semibold text-ok">You're the highest bidder. Wait for others…</p>}
      {left === 0 && <p className="mt-4 text-center font-semibold text-muted">Bidding closed.</p>}
      {note && <p className={cx('mt-2 text-center text-sm', note.ok ? 'text-ok' : 'text-live')}>{note.t}</p>}
    </div>
  );
}

function AnswerPad({ code, pub, me, priv }: { code: string; pub: Pub; me: Me; priv: Priv | null }) {
  const w = pub.q!;
  // The question text only ever reaches teams that may answer it (never the projector or other teams).
  const qt = priv?.q && priv.q.win === w.win ? priv.q : null;
  const q = { ...w, prompt: qt?.prompt ?? '', code: qt?.code ?? '', image: qt?.image ?? '', options: qt?.options ?? [] };
  const eligible = q.elig === 'all' || (q.elig === 'owner' ? q.owner === me.team : q.owner !== me.team);
  const [locked, setLocked] = useState<string | null>(() => { try { return localStorage.getItem(ANS(code, q.win)); } catch { return null; } });
  const [pick, setPick] = useState<number | null>(null);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const left = useLeft(q.deadline);
  const submit = async () => {
    const c = q.type === 'oneword' ? word.trim() : pick;
    if (c === null || c === '') return;
    setBusy(true); setErr('');
    const r = await submitAnswer(code, q.win, me.team, c);
    setBusy(false);
    const shown = typeof c === 'number' ? `${String.fromCharCode(65 + c)}. ${q.options[c]}` : c;
    if (r === 'ok') { buzz([30, 40, 80]); setLocked(shown); try { localStorage.setItem(ANS(code, q.win), shown); } catch { /* */ } }
    else if (r === 'rejected') { setErr(left > 0 ? 'Already answered for this team.' : 'Too late, time ran out.'); if (left > 0) setLocked('(already submitted)'); }
    else setErr('No connection. Try again quickly!');
  };
  return (
    <div>
      <div className="flex items-start gap-3">
        <Countdown deadline={q.deadline} total={pub.cfg.answerSec} size={84} />
        <div className="min-w-0">
          {q.n === 2 && <div className="mb-1 inline-block rounded bg-live/20 px-2 py-0.5 text-xs font-bold text-live">OPEN TO EVERYONE · {q.reward} pts</div>}
          {eligible && <p className="label">{q.category} · {q.reward} pts</p>}
          {eligible ? (qt ? <p className="mt-1 text-lg font-semibold leading-snug">{q.prompt}</p> : <p className="mt-1 text-lg text-muted">Loading the question…</p>) : <p className="text-lg font-semibold leading-snug">🔒 Question hidden</p>}
        </div>
      </div>
      {eligible && <CodeBlock code={q.code} className="mt-3 text-sm" />}
      {eligible && q.image && <img src={q.image} alt="" className="mt-3 max-h-48 rounded-xl" />}
      {!eligible ? (
        <p className="mt-4 flex flex-col items-center gap-2 rounded-2xl bg-panel-2/70 px-3 py-4 text-center text-muted"><span className="relative grid h-12 w-12 place-items-center text-2xl"><span className="ring-pulse" style={{ ['--rc' as string]: '#22e3ff' }} />🔐</span>{q.elig === 'owner' ? `${pub.names[String(q.owner)] ?? `Team ${q.owner}`} is answering in secret. If they get it wrong, it opens to everyone, so get ready!` : 'You missed it. The other teams are answering now.'}</p>
      ) : locked ? (
        <div className="a-lock mt-4 rounded-2xl border border-ok/50 bg-ok/10 p-4 text-center shadow-[0_0_40px_-12px_#2fd58a]">
          <div className="font-[family-name:var(--font-display)] text-2xl font-bold text-ok glow-ok">ANSWER LOCKED 🔒</div>
          <p className="mt-1">{locked}</p>
        </div>
      ) : !qt ? null : left === 0 ? (
        <p className="mt-4 text-center font-semibold text-live">Time's up. No answer sent.</p>
      ) : (
        <>
          {q.type === 'oneword' ? (
            <input id="p-word" className="field mt-4 !h-14 text-center text-xl" autoCapitalize="off" autoComplete="off" autoCorrect="off" maxLength={40} placeholder="One word" value={word} onChange={(e) => setWord(e.target.value)} />
          ) : (
            <div className="stagger mt-4 grid gap-2">
              {q.options.map((o, i) => (
                <button key={i} onClick={() => { setPick(i); buzz(12); }} className={cx('opt-btn tile flex items-center gap-3 px-3 py-3.5 text-left text-base font-semibold', pick === i ? 'border-info bg-info/15 shadow-[0_0_28px_-8px_#22e3ff]' : '')}>
                  <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl font-[family-name:var(--font-display)] transition-colors', pick === i ? 'bg-gradient-to-br from-info to-violet text-ink' : 'bg-ink/60 text-info')}>{String.fromCharCode(65 + i)}</span>{o}
                </button>
              ))}
            </div>
          )}
          <Btn variant="primary" size="xl" className="mt-3 w-full" disabled={busy || (q.type === 'oneword' ? !word.trim() : pick === null)} onClick={submit}>{busy ? 'Sending…' : 'SUBMIT ANSWER'}</Btn>
          <p className="mt-1 text-center text-xs text-dim">You can't change it after submitting.</p>
        </>
      )}
      {err && <p className="mt-2 text-center text-sm text-live">{err}</p>}
    </div>
  );
}

function ResultPhone({ pub, l, me, priv }: { pub: Pub; l: PubLot; me: Me; priv: Priv | null }) {
  const r = pub.res!;
  const mine = r.scores.filter((x) => x.team === me.team).reduce((a, x) => a + x.pts, 0);
  return (
    <div>
      {r.q && <p className="text-base font-semibold leading-snug">{r.q.prompt}</p>}
      {r.q && <CodeBlock code={r.q.code} className="mt-2 text-sm" />}
      {r.q && r.q.options.length > 0 && (
        <div className="stagger mt-3 grid gap-1.5">
          {r.q.options.map((o, i) => <div key={i} className={cx('rounded-xl border px-3 py-2 text-sm', i === r.answerIdx ? 'border-ok bg-ok/15 font-bold text-ok shadow-[0_0_24px_-8px_#2fd58a]' : 'border-line text-muted opacity-60')}>{String.fromCharCode(65 + i)}. {o}{i === r.answerIdx ? '  ✓' : ''}</div>)}
        </div>
      )}
      <div className="mt-3 text-center">
      <div className="label">Correct answer</div>
      <div className="font-[family-name:var(--font-display)] text-3xl font-bold text-ok">{r.answer}</div>
      {r.explain && <p className="mt-1 text-sm text-muted">{r.explain}</p>}
      </div>
      <div className={cx('mt-4 rounded-2xl p-4 text-center', mine > 0 ? 'bg-ok/15 shadow-[0_0_50px_-14px_#2fd58a]' : 'bg-panel-2/70')}>
        {mine > 0 ? <div className="a-slam font-[family-name:var(--font-display)] text-5xl font-bold text-ok glow-ok">+{mine} pts</div> : <div className="a-shake text-lg text-muted">{l.kind === 'vault' && l.owner !== me.team ? 'Not your vault this time.' : 'No points this time.'}</div>}
        {priv && <p className="mt-1 text-sm text-muted">Total: {priv.points} pts · {E.money(priv.purse)}</p>}
      </div>
    </div>
  );
}

function MyTeam({ pub, priv }: { pub: Pub; priv: Priv | null }) {
  const rank = pub.board?.find((r) => r.team === priv?.no)?.rank;
  if (!priv) return null;
  return (
    <div className="panel a-up p-4" style={{ animationDelay: '.1s' }}>
      <div className="flex items-baseline justify-between">
        <h3 className="truncate font-[family-name:var(--font-display)] text-lg font-bold uppercase">{priv.name}{priv.practice ? ' (practice)' : ''}</h3>
        {rank && <span className="text-sm text-muted">Rank <b className="text-fg">#{rank}</b> of {pub.board!.length}</span>}
      </div>
      <p className="text-sm text-muted">{priv.members.join(' · ')}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="tile p-3"><div className="label">Purse</div><div className="font-[family-name:var(--font-display)] text-2xl font-bold text-gold glow-gold"><RollNumber value={priv.purse} format={E.money} /></div></div>
        <div className="tile p-3"><div className="label">Points</div><div className="font-[family-name:var(--font-display)] text-2xl font-bold text-info glow-cyan"><RollNumber value={priv.points} /></div></div>
      </div>
      {priv.buys.length > 0 && (
        <div className="mt-3 flex flex-col gap-1 text-sm">
          {priv.buys.map((b, i) => <div key={i} className="flex justify-between gap-2"><span className="truncate"><b>{b.label}</b> {b.title}</span><span className="shrink-0 text-muted num">{E.money(b.price)} · {b.pts >= 0 ? '+' : ''}{b.pts}</span></div>)}
        </div>
      )}
    </div>
  );
}

function FinalPhone({ pub, me }: { pub: Pub; me: Me }) {
  const f = pub.final!;
  const r = f.rows.find((x) => x.team === me.team);
  return (
    <div className="panel hero-border a-pop p-6 text-center" style={{ ['--hb1' as string]: '#ffc83d' }}>
      <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold uppercase cyan-text">Final results</h2>
      {!r ? <p className="mt-4 text-lg">Watch the big screen… 👀</p> : (
        <>
          <div className="a-slam mt-4 font-[family-name:var(--font-display)] text-7xl font-bold num">{r.rank === 1 ? '🏆' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : `#${r.rank}`}</div>
          <p className="mt-1 text-lg">{r.rank <= 3 ? ['Champions!', 'Runner-up!', 'Third place!'][r.rank - 1] : `You finished #${r.rank} of ${f.rows.length}`}</p>
          <div className="mt-4 font-[family-name:var(--font-display)] text-4xl font-bold text-gold num">{r.points} pts</div>
          <p className="text-sm text-muted">{r.correct} correct {r.correct === 1 ? 'answer' : 'answers'}</p>
        </>
      )}
    </div>
  );
}

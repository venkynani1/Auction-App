// Team pass, keepsakes and the LinkedIn post. Everything a team (and each teammate) takes home.
import type { MemData, MemProfile, MemQuestion } from './engine';
import { money } from './engine';

export const PROGRAMME = 'NEXUS 2026';
export const ORGANISER = 'Hexaware Technologies';

/** What #mem/CODE/KEY reads: written by the team (selfie) and the host (profile, then the data at the end). */
export interface MemRecord { t?: number; selfie?: string; prof?: MemProfile | null; data?: MemData | null }

export function normMem(m: MemRecord | null): MemRecord | null {
  if (!m) return null;
  const arr = <T,>(v: T[] | Record<string, T> | undefined | null): T[] => (Array.isArray(v) ? v : v ? Object.values(v) : []);
  return {
    ...m,
    prof: m.prof ? { ...m.prof, members: arr(m.prof.members), college: m.prof.college ?? '' } : null,
    data: m.data ? {
      ...m.data, rank: m.data.rank ?? null,
      questions: arr(m.data.questions).map((q) => ({ ...q, options: arr(q.options), code: q.code ?? '', explain: q.explain ?? '', picked: q.picked ?? null, price: q.price ?? null })),
    } : null,
  };
}

export function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export const passId = (p: Pick<MemProfile, 'code' | 'team'>) => `CC-${p.code}-T${String(p.team).padStart(2, '0')}`;

function list(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The question this team is proudest of: the biggest points haul, hardest first. */
export function bestQuestion(qs: MemQuestion[]) {
  return qs.filter((q) => q.correct).sort((a, b) => b.pts - a.pts || (b.difficulty === 'Hard' ? 1 : 0) - (a.difficulty === 'Hard' ? 1 : 0))[0] ?? null;
}

function experienceParagraph(p: MemProfile, d: MemData, me: string | null) {
  const mates = p.members.filter((x) => x !== me);
  const bought = d.questions.filter((q) => q.how === 'bought').length;
  const best = bestQuestion(d.questions);
  const place = d.rank
    ? d.rank === 1 ? `and we finished 1st out of ${d.teamCount} teams 🏆` : `and we finished ${ordinal(d.rank)} out of ${d.teamCount} teams`
    : `alongside ${d.teamCount} teams`;
  const who = me ? `I teamed up with ${list(mates)} as "${p.name}"` : `our team "${p.name}" (${list(p.members)})`;
  const opener = me ? `In ${p.event}, ${who} (Team ${p.team}) for Code & Chaos` : `In ${p.event}, ${who} took on Code & Chaos`;
  const bestLine = best
    ? ` Our proudest moment: cracking "${best.title}"${best.category ? ` (${best.category})` : ''} under the clock for +${best.pts} points.`
    : '';
  return `${opener}, a live tech auction: every team got a virtual ${money(p.purse ?? 2000)} purse to bid on coding, tech and logic challenges, and the team that won a question had only 10 seconds to crack it. Miss it, and it opened up to every other team. We won ${bought} question${bought === 1 ? '' : 's'} at auction, answered ${d.correct} correctly and scored ${d.points} points, ${place}.${bestLine} It showed me how much quick thinking, smart risk-taking and trusting your team matter when the clock is ticking.`;
}

/** The standard NEXUS 2026 post, personalised for one person (their teammates, team, result and best moment). */
export function linkedInPost(p: MemProfile, d: MemData, me: string | null) {
  return `✨ Not onboarded yet, but already experiencing the journey!

They say a great career begins with a great opportunity. Sometimes, it begins with an unforgettable experience.

Participating in ${p.event} as part of NEXUS 2026 by Hexaware Technologies was one such experience for me.

${experienceParagraph(p, d, me)}

What started as an exciting event turned into a wonderful opportunity to challenge myself, think differently, collaborate with others, and build connections with people who could be part of my future professional journey.

As an aspiring professional preparing to transition from campus to corporate, initiatives like these remind me that professional growth is not limited to technical knowledge. It is equally about creativity, confidence, adaptability, teamwork, and the willingness to learn.

Experiencing this environment even before my official onboarding makes me all the more excited about the journey ahead with Hexaware.

A huge thank you to everyone who made this experience possible and for investing in the growth and engagement of future talent.

@Vinod Chandran
@Satyendu Mohanty
@Krishna Balagurunathan
@ShyamalaLakshmi I
@Babu Duraiswamy
@Chellameena A
@Sudha G
@Annsen V
@Gokulakrishnan K
@Kirit Balasubramaniam
@Venkatesan Ramadass
@Nishanth S
@Hari Krishnan

@Hexaware Technologies
@Mavericks 360 from Hexaware
@Venkatesh Ragipati

Here's to new connections, fresh perspectives, exciting challenges, and endless possibilities! 🚀

Before the first day. Beyond the classroom. Towards a brighter future.

#NEXUS2026 #Hexaware #HexawareTechnologies #Mavericks360 #FutureHexawarian #CampusToCorporate #PreOnboardingExperience #FutureOfWork #YoungProfessionals #Creativity #Collaboration #LearningJourney #NewBeginnings`;
}

/** Shrink a photo to a small JPEG data URL (fits comfortably in the database, uploads fast on venue Wi-Fi). */
export async function prepareSelfie(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose a photo.');
  let src: CanvasImageSource & { width: number; height: number };
  try { src = await createImageBitmap(file); } catch {
    src = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that photo. Try another one.')); i.src = URL.createObjectURL(file); });
  }
  for (const [max, q] of [[1024, 0.78], [880, 0.7], [720, 0.62], [560, 0.55]] as const) {
    const k = Math.min(1, max / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= 280_000) return url;
  }
  throw new Error('That photo is too large. Try another one.');
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older browsers */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  const ok = document.execCommand('copy'); ta.remove();
  return ok;
}

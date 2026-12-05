# Code & Chaos: host guide

Everything happens in your browser. Host laptop: **https://auction-app-eosin.vercel.app/#cc**

## Before the day (5 minutes)
1. Open the host link → **Create event**: event name, date and number of teams (e.g. 30) → **Create event**. You land on the host console with a 6-letter event code (top left).
2. Optional: **Settings & log**: starting purse (default ₹20 Cr), auction timer (25 s), answer timer (10 s max), bid steps (₹5 L below ₹1 Cr, then ₹0.25 Cr), what other teams get when the winner misses (50%), default bidding (out loud or on phones), when the leaderboard shows on the projector.
3. Optional: **Teams**: which team numbers may register, and a registration code teams must type.
4. Optional but recommended: **📱 Add device** (top right) → scan the QR with a helper's phone or second laptop. It can run the auction too, and takes over if the main laptop dies.

Run the event from the laptop that created it. Keep it plugged in, online, with the screen on.

## On the day
| You click | Projector | Team phones |
|---|---|---|
| **Projector ↗** (drag that window to the projector, **⛶ Full screen**, click once to turn on sound) | QR code, event code, team names popping in as they register | ONE person per team scans → registers (team name, all four names, college, a 4–6 digit PIN) → gets the next free team number → takes or uploads a **team selfie** → gets the **team access pass** (downloadable). **Teammates: get the pass on your phone** shows a QR that teammates scan to save the same pass. The PIN is only for signing in again on another phone |
| **Start practice auction** (optional) | Practice lots with dummy money | Practice bidding and answering. Nothing counts |
| **▶ Start actual event** | Live auction, leaderboard | Every team gets ₹20 Cr and 0 points. Registration closes |
| **▶ NEXT QUESTION** (random question, or pick one, or only Medium / Hard) | Lot number, title, category, difficulty, base price, reward, countdown | Same, plus their purse |
| Teams shout bids → **End bidding now** (or let the timer run out) → type the **winning team number** and **final price** → **CONFIRM SALE 🔨** | SOLD! to the team, for the price | Winning phone: "You won it!" |
| **REVEAL QUESTION** | "Team X is answering…". The question is **not** shown | The question appears **only on the winning team's phone**. 10 seconds to answer |
| *(automatic)* Right answer | Question + correct answer revealed, points awarded | Their points |
| *(automatic)* Wrong or no answer | "Team X missed it!": open to everyone | The question appears on **every other team's** phone for 10 seconds. Each correct team gets 50% of the reward |
| *(automatic)* Window closes as soon as everyone allowed has answered, or the timer ends | The question, the options with the correct one lit up, the explanation, who scored | Correct answer and their points |
| **NEXT QUESTION ▶**: as many as you like | Next lot | — |
| **🏁 Finish auction** → **Reveal 3rd place** → **Reveal runner-up** → **Reveal champions** | Podium, winner revealed last | Their final place |

**Scoring:** Medium questions 100 points, Hard 200. Prices only spend virtual money: **the leaderboard is points only**, money left in the purse counts for nothing. Ties go to more correct answers, then to whoever reached the score first.

**Bids:** every question opens at ₹20 L. Bids go up ₹5 L at a time up to ₹1 Cr, then ₹0.25 Cr at a time (95 L → 1 Cr → 1.25 Cr → 1.5 Cr …). The projector and every phone show this rule and the next bids (e.g. NEXT ₹1 Cr → ₹1.25 Cr → ₹1.5 Cr), so teams always know what to shout. A team can't pay more than its purse; **CONFIRM SALE** checks it.

**Typing the price:** in lakh or Cr, whichever is easier. Type `45` for ₹45 L, or `1.25` for ₹1.25 Cr (a number with a decimal point switches to Cr by itself; you can also tap **Lakh** / **Cr**, or type `45 L` / `1.25 Cr`). The box shows what it means, e.g. "= ₹1.25 Cr", before you confirm. The same works for the optional verbal bid on screen, and for teams typing their own amount when bidding on phones.

## Bidding on phones instead of out loud
- In **NEXT QUESTION**, set **Bidding** to **📱 On team phones** (or make it the default in **Settings**).
- Teams get bid buttons on their phones; the projector shows the highest bid and team live.
- When the timer ends, the highest bid is filled in for you → **CONFIRM SALE**. To sell to someone else (e.g. a phone died mid-auction), change it and type a reason.

## Other buttons
- **+10 s**: more bidding time. **Mark unsold**: nobody wants it → **Ask everyone** (every team can answer for a smaller reward) or **Skip → next question**.
- **Show leaderboard**: after a result, shows the full standings on the projector between questions.
- **± Points / cash** (Quick actions): give or take points (e.g. a bonus game). Needs a reason.
- **Show question & answer (only on this screen)**: under the lot title on your console, so you can read it out after the reveal.
- **Questions**: 205 built-in questions (multiple choice, true/false, type the answer, spot the bug, guess the output, fill the blank, odd one out, emoji, movies, cricket…). **Add**, **Edit**, archive, or **Import** your own (JSON or CSV). **Played** lists every question so far.

## If something goes wrong
- **A team's phone dies or they switch phones** → on the new phone, scan the QR → **Already registered? Sign in** → team number + PIN. The old phone is signed out.
- **A team forgot its PIN** → **Teams** → **Reset PIN** on its row → tell them the new PIN.
- **Typo in a team's names** → **Teams** → **Edit names**.
- **A team registered twice / needs to start over** → **Teams** → **Clear** (its points and purchases stay).
- **Technical problem during a question** (Wi-Fi dropped, phone froze) → **Void & replay**: throws away that question's answers and points and opens a fresh 10 seconds. Needs a reason.
- **Wrong points given** → **± Points / cash** with a negative number.
- **The host laptop dies** → on the device you added with **📱 Add device**, press **Make main**. Nothing is lost: the game saves after every click.
- **Projector shows "Reconnecting"** → wait a few seconds, or reload the page. It picks up exactly where the game is.
- **Finished too early** → **Back to the auction** on the final results screen.

## After the champions are revealed: memories
- On every team phone, and on every teammate's phone that scanned the pass QR, **Your memories** appears:
  - **Who are you?**: each person taps their own name.
  - **Download memories**: a ZIP with the team access pass, the final scorecard, a card for every question the team played (the question, what they answered, the correct answer, the points), the team selfie and their LinkedIn post.
  - **Copy LinkedIn post**: the NEXUS 2026 post written for that person: it names their teammates, the team name, final position, points and their best question.
  - **Share with teammates**: a QR code (and link) that opens the same memories on any phone, no login.
- **Settings & log → Export results (CSV)**: full results, every lot and the audit log for your records.

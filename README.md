<p align="center">
  <a href="https://zero-hour-mini-shift.vercel.app/"><img src="./logo.png" width="240" alt="Zero Hour Mini Shift logo"></a>
</p>

# Zero Hour: Mini Shift

**[Play the live game](https://zero-hour-mini-shift.vercel.app/)** · Free to play in a desktop or mobile browser

Zero Hour: Mini Shift is a top-down driving and exploration game set in a coastal city. Start with the Unit car and $100. Chase a suspect, pick up a taxi passenger, or park by the beach and finish a delivery on foot. Spend your earnings on new cars, upgrades, and repairs.

## Gameplay

| Desktop and mobile landscape | Mobile portrait |
| :---: | :---: |
| <img src="./docs/screenshots/desktop.png" width="620" alt="Desktop police car chasing a red suspect toward the first Coast Run checkpoint"><br><img src="./docs/screenshots/mobile-landscape.png" width="620" alt="Landscape mobile controls while repairing a broken-down car on Ocean Boulevard"> | <img src="./docs/screenshots/mobile-portrait.png" width="294" alt="Portrait mobile controls and the green delivery route for the Courier mission on foot"> |

The desktop view shows a police chase. The mobile views show a roadside repair and a beach delivery, captured with touch controls in Chrome’s mobile emulator.

## Your first shift

Open **Missions** with `M` or tap the button beside **Garage**. Each mission shows its reward, completed steps, and any time remaining.

| Follow | What to do |
| --- | --- |
| Purple rings | Drive through checkpoints. For taxi pickups and parking, stop inside the ring. |
| Green markers | Walk to the marker and hold `E` or the on-screen action button. |
| Blue line | Walk to a working car, then press `G` or tap the car to get in. |

**Try Courier first.** Pick up the parcel and deliver it for $300 and 600 points. That pays for the Dash, your first car upgrade.

## Features

- **Five driving missions** — Coast Run, City Taxi, Express, Speed Test, and Park Tour.
- **Seven on-foot missions** — Courier, Cleanup, Power, First Aid, Photo Walk, Water Run, and Radio Relay.
- **Police and mechanic duties** — Stop the red car for $600 or repair a smoking orange car for $450.
- **Flexible mission progress** — Switch jobs without losing checkpoints or remaining time. Completing a job starts the next one. Routes change on repeat rounds.
- **Garage** — Buy the Dash, Blaze, or Volt. Each car has three upgrade levels for top speed, acceleration, and grip. On foot, use **Call car** to bring a working car you own nearby for free.
- **Vehicle damage** — Each car has 200 HP. If yours is totaled, you get out automatically and can take another car. Garage repairs cost $2 per missing HP.
- **Collectibles** — Gold stars give 100 points and blue gems give 250 on foot. Collect five in 25 seconds for 500 bonus points and 10 HP on a working car.

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Accelerate | `W` or `↑` | Gas |
| Brake, then reverse | Hold `S` or `↓` | Hold Brake |
| Steer | `A` / `D` or `←` / `→` | Left / right arrows |
| Drift | Hold `Shift` while steering | Hold Drift or slide up while steering |
| Exit or enter a car | `G` or `Enter` | Exit / Enter, or tap a nearby car |
| Walk | `WASD` or arrow keys | Joystick |
| Sprint | Hold `Shift` | Hold Run |
| Repair or perform a job action | Hold `E` | Hold the action button |
| Switch role while driving | `1` Mechanic, `2` Police | Tap the role label |
| Toggle police siren | `Space` | Siren |
| Open missions | `M` | Missions |
| Open garage | `B` | Garage |
| Toggle route and duty GPS | Click the mission strip | Tap the mission strip |
| Fullscreen | `F` | Fullscreen icon |
| Pause and settings | `P` or `Esc` | Pause icon |

## Saved progress

The game saves progress in the current browser on this device. Saves do not sync between devices. Clearing site data removes your save.

Open **Pause** to review the manual, hide the desktop control guide, or adjust audio and touch controls. **Reset game** asks for confirmation before clearing your progress and starting a new shift with $100.

## Web analytics

The live game uses [Vercel Web Analytics](https://vercel.com/docs/analytics) for aggregate visitor and page view counts, countries, device types, and referring sites when available. Local games and preview deployments skip analytics. Game saves stay in your browser.

### Gameplay statistics

The live game also reports active time and completed missions, including police and mechanic duties. You can turn this off in **Pause → Manual → Controls**. This setting is separate from Vercel Web Analytics.

- A player is a random ID stored in one browser profile. Different browsers or cleared storage can count as different players. No account or email is required.
- A session starts on the first gameplay action in a page load. Menus, hidden tabs and time beyond 15 seconds without gameplay input are excluded. Holding a movement control counts as input.
- The game sends cumulative updates at the start, at mission completion, every two active minutes, and on pause, inactivity or exit. Abrupt exits, offline play and blocked requests can cause undercounts.
- A production-only Vercel function writes these statistics to private Blob storage with a 30-day expiration. The report counts the latest retained totals for each session once. Client reports are estimates, not verified scores.

### Owner report

From a trusted checkout linked to the Vercel project, install dependencies with `pnpm install --frozen-lockfile` and sign in to the Vercel CLI. Run the following command to generate a local snapshot.

```sh
vercel env run -e production -- node tools/report.mjs
```

Open `gameplay-report.html` locally. It shows distinct browsers, sessions, active time per player, averages, and mission completions. Run the command again to refresh. Keep this file and production credentials private.

## Run locally

The game uses HTML, CSS, JavaScript, and Canvas. No build step is required. From the repository root, run the following command with Python 3 installed.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local game](http://127.0.0.1:8000/). Local play uses a separate save from the live game.

## Challenges and invites

Tap the points star or open Daily & ranks from Missions or Pause. Today's points accumulate from pickups, streak bonuses and missions, independently of the existing lifetime score. The daily goal and total reset at midnight UTC. Save a PNG or share a challenge link. Rankings are opt-in and show each browser's best daily total for the selected period. Ranked points are computed from timed online actions. Each session uses a server-issued ticket and sequential batches. Replay checks cover map travel, pickup cooldowns, mission checkpoints and timed kitchen actions. The server stores a private eligible best before public posting. Interrupted sessions, offline play, partial missions and old unverified totals may differ from local stats. Replaying plausible actions through automation is still possible. Run node tools/rules-test.mjs for regression tests.

The arcade endpoint also serves Better Half. Its origin allowlist and the two clients' canonical URLs must be updated together if domains change. The existing private database stores ranks and first-touch invite conversions separately per game. The admin invite table groups first referred opens by the selected period and counts how many of those browsers subsequently played from the link. These are browser estimates. No rooms or chat data are collected by this endpoint. Local player keys are required to remove posted scores. Clearing site data loses access to that identity.

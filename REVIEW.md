# CFI review sheet

**Reviewed by the school's CFIs on 14 Nov 2026.** The C172S items were approved or changed as they asked (✅). Everything in the P-Mentor, DA42, Commercial/CFI and multi-engine sections was confirmed as written. Former **check** items are now marked *(confirmed)*.

## C172S

Every number below lives in `src/data/aircraft.ts` (C172S profile) or `src/data/airports.ts`. Change it there and every maneuver that uses it updates. Step text is in `src/maneuvers/*.ts`.

Items once marked **check** were technique choices that vary between schools; all are now settled.

## Takeoffs and landings (KCXW runway 22, calm wind)

| Maneuver | Numbers used | Check |
|---|---|---|
| Normal takeoff | Flaps 0°, rotate 55, liftoff ~58, Vy 74, ~700 fpm | ✅ CFI: flaps 0° (changed from 10° on 16 Nov) |
| Normal landing | Flaps 30°, 65 KIAS, ~1,500 RPM, 3° path to match the PAPI, aim two stripes (~400 ft) before the 1,000 ft markers, touch down on them, ~48 KIAS | ✅ CFI: 65 on the glidepath. Changed 25 Dec from 3.5° |
| Crosswind landing (wing-low) | Wind 314° at 10 kt (direct, from the right). Crab ~9° on final, transition to the slip at ~350 ft AGL, ~5° right wing low, flaps 20° at 65 KIAS, right main first, aileron to full on rollout | ✅ CFI 25 Dec: early transition to the slip. **check (after Christmas):** C172S maximum demonstrated crosswind by flap setting, against the school's POH: is 20 kt at flaps 10° or 20°? (15 kt at full flaps.) Not shown in the app yet. Also P-Mentor and DA42 landing flaps against the AFM |
| Soft-field takeoff | Flaps 10°, rolling start, liftoff ~45, ground effect to Vx 62, Vy 74, flaps up at 300 ft AGL | ✅ CFI: flaps up at 300 ft AGL |
| Soft-field landing | Flaps 30°, 61 KIAS, ~1,300 RPM in flare, touchdown ~42, nose held off, no braking | ✅ |
| Short-field takeoff | Flaps 10°, full power on brakes, rotate ~51, 56 KIAS to 50 ft, flaps up after 60, Vy 74 | ✅ |
| Short-field landing | Flaps 30°, 61 KIAS, 4.5° path, idle at the obstacle, touchdown ~45 within 200 ft, flaps up, heavy braking simulated aloud | ✅ CFI: verbally simulate heavy braking |
| Forward slip | Flaps 0°, 65 KIAS, idle, ~450 ft high, left wing low with right rudder, ~1,150 fpm | ✅ |
| Go-around | Full power, flaps to 20° immediately, 60 KIAS, flaps 10° then up above 65, Vy 74 | ✅ |
| Pattern lap | Takeoff with flaps 0°, as the normal takeoff; see `claude/project-decisions.md` | ✅ |

## Ground reference (800 ft AGL, 90 KIAS, 2,200 RPM, wind 360° at 10 kt)

| Maneuver | Shown | Check |
|---|---|---|
| Rectangular course | 1,200 × 800 m field, flown ¼ nm (0.29 statute mile) outside, left turns, 45° entry to downwind, 500 m corner radius, max bank ~30° | ✅ CFI: ¼–½ mile. Corners widened 25 Dec (was ~36°) |
| S-turns | Wings level 3 seconds after each road crossing, then 500 m (1,640 ft) radius, max bank ~30° | Changed 25 Dec: 3-second wait, wider turn |
| Turns around a point | Downwind entry, wings level 3 seconds past abeam, then an 800 m (0.50 statute mile) circle, one left turn, max bank ~26° | Changed 25 Dec: 3-second wait, wider circle. CFI: ¼–½ mile, one lap |

## Slow flight and stalls (3,000 ft MSL over 1,000 ft terrain)

| Maneuver | Numbers used | Check |
|---|---|---|
| Slow flight | Flaps 30°, 50 KIAS, ~1,950 RPM, 15° turns, 200 ft climb and descent | ✅ CFI: 50 kt, or +10/−0 kt above the stall horn (~45) |
| Power-off stall | Flaps 30°, 65 KIAS stabilized descent, idle, landing attitude, horn ~46, stall ~40, recover with flaps 20° then up | ✅ CFI: full stall |
| Power-on stall | Clean (flaps 0°, takeoff configuration), slow to 55, ~2,300 RPM (≥65%), recover to Vx then Vy | ✅ CFI: straight ahead, flaps 0° (changed 16 Nov) |

## Emergencies

| Maneuver | Numbers used | Check |
|---|---|---|
| Emergency descent | 4,000 → 2,000 ft MSL, idle, 40° bank, 120 KIAS clean, ~2,000 fpm | ✅ |
| Emergency approach | Best glide 68, engine-failure checklist from the POH, overhead approach to a field, flaps 20° on final, terminated at 500 ft AGL | ✅ |

---

# Additions: P-Mentor, DA42, Commercial, CFI and Multi add-on

Sources: Tecnam P-Mentor AFM (sections 2, 4, 5), DA42 AFM Doc. 7.01.05-E Rev. 8 (N327TS), and the school ASEL Maneuvers Guide. Items marked *(confirmed)* were my assumptions, not from those documents, and were confirmed by the CFIs.

## How sections map to airplanes

| Section | Airplanes | Standards used |
|---|---|---|
| Private | C172S, P-Mentor | Private ACS |
| Commercial | C172S, P-Mentor | Commercial ACS: steep turns 50°, speeds ±5 kt, landings within 200 ft (short-field 100 ft), slow flight ±50 ft |
| CFI | C172S, P-Mentor | Commercial standards, plus the three demonstration stalls |
| Multi add-on | DA42 | Commercial ACS (AMEL) |

*(confirmed)* Task codes. Commercial codes reuse the Private area/task letters with a `CA` prefix; the CFI demonstration stalls are shown as `AI.X.F/G/H`. Verify against the current ACS documents.

## Tecnam P-Mentor

| Item | Value | Source |
|---|---|---|
| Vr / Vx / Vy / glide | 53 / 65 / 70 / 70 KIAS | AFM 4-4 |
| Vs0 / Vs1 | 45 / 50 KIAS | AFM 5-7 |
| Va / Vno / Vne | 102 / 107 / 135 KIAS | AFM 2-4 |
| Vfe T/O / LAND | 106 / 96 KIAS | AFM 2-4 |
| Cruise | 23" MP / 2,060 RPM | Guide |
| Ground reference | 20" MP / 2,060 RPM | Guide |
| Power back to slow | 14" MP / full prop | Guide |
| Power-on stall | 1 notch flaps, slow to 60, 17" MP / full prop, max 15° pitch | Guide |
| Pattern | crosswind at 400 ft AGL, downwind 80, base 70, final 60, touchdown ~55 | Guide |
| Short-field final | 55 KIAS | Guide |
| Accelerated stall entry | 80 KIAS | Guide |
| Power-off 180 glide | 70 KIAS | Guide |

*(confirmed)*
- Cruise speed at 23"/2,060 taken as 95 KIAS (used as the entry speed for steep turns, chandelles and lazy eights).
- Slow-flight holding power shown as 18" MP (the guide says it varies).
- Steep-turn power increase shown as +2" MP (the guide says 200–300 RPM, which is P2002 wording).
- Takeoff with flaps T/O, flaps up above 300 ft AGL; soft-field liftoff ~45, touchdown ~46; go-around climb 61 (Vy, flaps T/O).
- Emergency descent at 100 KIAS, 40° bank.
- Flap angles 15°/35° are assumed and only affect the animation.
- The P-Mentor shows a G3X Touch PFD laid out like the school's airplanes: full-width horizon, airspeed tape (TAS above, GS below), altitude tape with selected altitude, VSI scale and baro, slip indicator under the aircraft symbol, compass rose with HDG and CRS boxes, wind box and a flap/trim indicator. The top bar and the side panes are left out.
  - *(confirmed)* The OAT, local time and GPS fields on the bottom line are placeholders.
- The P-Mentor throttle and propeller, and the DA42 power levers, are drawn as levers seen from behind the seat (forward = up = more).

## Guide items where the app differs (decided)

- **Eights on pylons entry:** the guide says "enter upwind"; the app enters diagonally with the wind behind, as in the Airplane Flying Handbook.
- **Emergency descent altitude:** the guide's set-up line says "between 600 and 1,000 AGL", which looks copied from the ground-reference pages. The app starts 3,000 ft AGL.
- **C172S pattern:** turns crosswind 300 ft below pattern altitude; confirmed, the 400 ft AGL rule stays P-Mentor only.
- **Steep spiral:** the app's bank ranges about 30–47° for a constant radius in 10 kt of wind.

## Diamond DA42 (TAE 125 diesels)

| Item | Value | Source |
|---|---|---|
| Vr / Vy (= Vx) | 72 / 79 KIAS (above 1,700 kg) | AFM 4A.2 |
| Approach flaps UP / APP / LDG | 86 / 82 / 78 KIAS | AFM 4A.2 |
| Go-around minimum | 82 KIAS | AFM 4A.2 |
| Vmca / Vyse | 68 / 82 KIAS | AFM 2.2, 2.3 |
| Stall clean / LDG | 64 / 57 KIAS (1,785 kg) | AFM 5.3.4 |
| Va | 120–126 KIAS | AFM 2.2 |
| Vfe APP / LDG, Vle | 137 / 111, 194 KIAS | AFM 2.2 |
| Restart envelope | 80–120 KIAS | AFM 2.4 |

*(confirmed)* Power settings (mine, not from the AFM): cruise 65% load, downwind 45%, approach 30%, slow flight 50%, power-on stall 65%, single-engine level flight 85%, single-engine approach 55%.

*(confirmed)* Technique:
- Every takeoff (added 25 Dec at CFI request): hold the brakes at 50% load and check the engine instruments on both engines, then release and go to 100%. Short-field goes on to 100%, holds it on the brakes, then releases (✅ CFI 25 Dec).
- Pattern 100 / 90 / 78 KIAS, gear down on downwind, flaps APP abeam, LDG on final, touchdown ~65.
- Steep turns and airwork at 120 KIAS and 4,500 ft MSL.
- Slow flight at 66 KIAS, gear down, flaps LDG.
- Accelerated stall entry 92 KIAS.
- Emergency descent clean at 120 KIAS, 40° bank.
- Vmc demo: left engine idle, right 100%, stops at 70 KIAS (stall warning margin), recovery to 82.
- Engine failure after liftoff at 400 ft AGL; single-engine climb shown at 200 fpm.
- Feathering wording "ENGINE MASTER OFF" — confirm against the AFM checklist; critical engine is listed as none.
- The left engine is the failed one in every scenario.

## Commercial and CFI maneuvers (both singles)

| Maneuver | Shown |
|---|---|
| Chandelle | Left, entry at cruise, 30° bank, pitch to 12.5°, ends ~6 kt above clean stall |
| Lazy eight | Right then left, 15° bank at 45°, 30° at 90°, ~250 ft gained, minimum speed ~1.3 Vs |
| Eights on pylons | Pylons 0.9 nm apart, 10 kt wind, altitude follows GS²/11.3 |
| Steep spiral | Three turns from 4,500 ft AGL at best glide |
| Power-off 180 | 850 m downwind offset, calm wind, flaps T/O (10°) on base, full on final |
| Accelerated stall | 3,500 ft AGL, 45° bank, recover at the warning |
| Secondary / cross-controlled / elevator trim stalls | Entered from an idle glide, recovered at first indication |

## New: Clearing Turns and Pre-Maneuver Checks (all airplanes, all sections) — awaiting review

Flown at each airplane's airwork altitude, heading 360°, in this order:

1. Pick the practice area (recover by 1,500 ft AGL or higher, landing field nearby, landmark).
2. Clearing turn left 90° at 30° bank, then right 90° back to the entry heading.
3. Radio call: “Area traffic, [type] [callsign], [altitude], [position from landmark], maneuvering for the next [time], area traffic.”
4. Altitude on a round number, airspeed at or below Va (steep-turn entry speed), trimmed.
5. Configure — **check** each list against your school's checklist:
   - C172S: fuel selector BOTH; mixture for the altitude; landing light ON; seatbelts, loose items; engine instruments green.
   - P-Mentor: fuel pump ON; fuel selector on the fuller tank; landing light ON; seatbelts, loose items; engine instruments green.
   - DA42: fuel selectors ON (crossfeed off); electric fuel pumps ON; landing and strobe lights ON; gear and flaps as the maneuver requires; seatbelts, loose items; engine instruments green on both engines.
6. Ready: outside reference on the entry heading, final look, begin.

**check:** two 90° turns vs one 180°; 30° bank; radio-call wording.

## New from the school's C172S guide — awaiting review

- **Verbal callouts (C172S):** shown as “Say” lines in the step where they happen. Normal takeoff: “Runway 22”, “Gauges green, airspeed alive”, “Rotate”. Short field: “Runway 22”, “Gauges green”, “Airspeed alive”, “Rotate”, “50, Vx, flaps 10”, “200, Vy, flaps 0”. Soft field: “Runway 22”, “Gauges green, airspeed alive”, “Vx, climb”, **“300, Vy, flaps 0”** (the guide says 200; the app raises flaps at 300 ft per the CFIs).
- **Recovery From Unusual Flight Attitudes (C172S and P-Mentor, Private, PA.VIII.E):** nose high (17° up, 30° bank, airspeed decaying to ~65) → full power, nose to the horizon, wings level; nose low (11° down, 45° bank, airspeed building to ~120) → power idle, wings level first, then nose up. **check:** attitudes and speeds.

## 3D models

- **DA42** (helijah, CC BY 4.0) is rigged by `tools/prepare-da42-model.mjs`:
  - Moving parts: both 3-blade propellers, inboard and outboard flaps, ailerons, elevator, rudder and retractable gear.
  - Gear sequence (about 6.5 s; reverses on extension): the nose gear folds forward into the nose well and its two doors close; then each main gear folds inboard toward the belly. The door on the outside of each leg ends up flush with the wing skin, and an inner door closes the rest of the well.
  - The nose gear folds forward because that is where this model's nose well is (and, as I understand it, how the real DA42 retracts). It can be reversed in `src/data/modelRigs.ts` if needed.
  - The inner main-gear doors and the nose doors are drawn by the app; the model's own nose doors are hidden because they did not close cleanly.
  - The left propeller winds down and stops after the left engine fails.
  - Painted plain white: the source model's green stripes and logos are removed by the prep script.
  - The model came with the left nose baggage door open; it has been closed.
- **P-Mentor** is an original model built in code for this app (`src/components/PMentorModel.ts`) to the published dimensions (length 6.74 m, span 9.00 m, height 2.50 m, wing area 128 sq ft, two-blade prop), using the P2002 Sierra only as a visual reference. Plain white. Ailerons, flaps, the all-moving stabilator, rudder and propeller move. **check:** overall look and proportions against your airplanes.

## New: Conway airfield, ground and paint (25 Dec) — awaiting review

- **Runway 4/22:** now 6,005 × 100 ft (2025 survey; the runway 4 end was extended). The app used 5,500 ft before.
- **From published data:** 2-light PAPI on the left at 3.00°, REIL and runway edge lights at both ends, parallel taxiway on the northwest side, terminal ramp midfield, corporate apron north, T-hangars south, fuel at the northwest corner of the terminal ramp.
- **Layout:** aprons, hangars, five T-hangar rows, taxiway connectors, roads, river, side channel and woods traced from a satellite view and scaled to the old 5,500 ft runway it shows; the seven corporate hangars come from a newer close-up (the school's is third from the north). Taxiway A runs to the new runway 4 end, as shown under construction in the newest photo, and the old end connector stays (confirmed 25 Dec); wind cones, beacon and PAPI from the FAA sketch (`src/data/conwayMap.ts`). **check:** the river beyond about 2 km is extended by eye; the fields are generic, not the real ones.
- **3° glidepath:** normal, crosswind and pattern landings now fly 3.0° (one white, one red on the PAPI, two red just before touchdown), aiming two stripes before the 1,000 ft markers and touching down on them. The pattern flew about 4.4° before. **check:** the pattern now turns base about 350 m (0.2 nm) further out, starts down a little faster before final, and rolls out on final at roughly 290–320 ft AGL. Soft-field, forward slip, go-around and single-engine landings keep 3.5°, short-field 4.5°.
- **Paint:** from photos. DA42 N327TS, P-Mentor N92CF (gold and black, canopy and gear rebuilt from a photo), C172S N407MD. School and maker logos are left off. Lines are approximations.

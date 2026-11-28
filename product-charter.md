# Product Charter — Long-Distance Route Weather Comparison

> **Final charter for Assignment 9.9.** Decision: build a bounded local course prototype using invented mock data. This is a learning prototype decision; it does not authorize live data connections, deployment, or use to plan a real trip. The problem framing and product choice come from Oakley. No Chapter 6 source files or external source records were supplied for this product. All route and forecast values below are fictional.

## 1. User situation and problem

**Candidate user:** A driver planning a long-distance road trip.

**Working hypothesis:** A driver may want to avoid harsh or dangerous weather, even if doing so adds some distance, but may have difficulty estimating arrival times at points along multiple possible routes and locating the forecast for each point at the estimated arrival time. This problem statement comes from Oakley’s description; no driver interviews, observed trips, or usage records were provided to verify it.

## 2. Evidence and limits

No external sources or Chapter 6 research records were supplied for this product. The available basis is Oakley’s problem description: it identifies a possible planning difficulty and concern about changing forecasts, but it does not establish how often drivers encounter the problem, what tools they currently use, whether they want a comparison tool, or whether a prototype could produce accurate route or forecast data.

No source has been selected for road routes, travel-time estimates, or weather forecasts. No claims in this charter establish that a route or forecast is current, complete, accurate, or safe to rely on.

## 3. Intended useful outcome

**Prototype outcome:** Given the two supplied mock route options, a departure time, route distances, leg durations, and mock forecast records, a person can compare calculated arrival times and associated mock weather conditions side by side. Display routes in ascending order of total travel time to help the person browse them. This is sorting by one stated measure, not an assessment of overall preferability; the person chooses what to do.

**Longer-term product direction:** Support more than two supplied routes and sort them by a clearly named browsing measure such as total travel time. This direction does not include an overall preference score or route recommendation.

**Hoped-for benefit, untested:** Seeing route distance, travel time, arrival time, and forecast conditions together might make the weather-versus-distance tradeoff easier to consider. No improvement in trip planning, safety, or decision quality has been measured.

**Revise/stop condition:** Revise the design if it hides a missing forecast, misaligns a forecast with an estimated arrival time, or implies that it has determined which route is safe. Do not treat passing the mock cases as evidence that real travel conditions are predicted accurately.

## 4. Constraints

- Use invented route, time, and forecast records only for the charter and later course prototype; do not use the prototype to plan or make a real trip.
- Do not connect to live mapping, traffic, road-condition, or weather services in this charter’s mock-data scope.
- Display only the supplied mock values; identify unavailable forecast details as **unknown** rather than estimating or filling them in.
- Keep all times in one stated fictional local time zone in the mock cases; time-zone conversion and daylight-saving behavior remain unresolved.
- Do not claim that the displayed conditions are safe or dangerous; no hazard thresholds or validated decision rules have been supplied.

## 5. Non-goals

- No route generation, turn-by-turn navigation, traffic prediction, road-closure reporting, or detour planning.
- No automatic route selection, overall preference ranking, score, or recommendation. A clearly labeled sort by total travel time is allowed to help people browse routes.
- No guarantee that weather forecasts, estimated arrival times, or route details are accurate or current.
- No classification of a route as safe, dangerous, or suitable, and no promise to prevent weather-related harm.
- No inference about driver demand, adoption, willingness to pay, or marketability; these are outside the present charter’s purpose.

## 6. Mock data

**Every value below is invented and represents no real route, place, trip, or forecast.** C1 shared input: departure at **7:00 a.m. on June 12, 2027**, in one fictional local time zone; the route-point arrival times are calculated from the listed leg durations, and the forecast fields are mock values associated with those arrival times.

| Route | Mock distance and travel time | Point and leg from prior point | Estimated arrival | Mock forecast at arrival |
|---|---:|---|---|---|
| **Route A — High Pass** | 420 miles; 6 hours 30 minutes | Summit Pass; 3 hours from origin | 10:00 a.m. | 45°F, snow showers, 70% precipitation probability, 24 mph wind |
| Route A — High Pass | — | Pine Junction; 2 hours from Summit Pass | 12:00 p.m. | 48°F, rain, 40% precipitation probability, 16 mph wind |
| Route A — High Pass | — | Destination; 1 hour 30 minutes from Pine Junction | 1:30 p.m. | 56°F, cloudy, 10% precipitation probability, 8 mph wind |
| **Route B — South Valley** | 465 miles; 7 hours 10 minutes | Valley Crossing; 3 hours 30 minutes from origin | 10:30 a.m. | 68°F, clear, 5% precipitation probability, 6 mph wind |
| Route B — South Valley | — | Desert Junction; 3 hours from Valley Crossing | 1:30 p.m. | 74°F, rain, 30% precipitation probability, 12 mph wind |
| Route B — South Valley | — | Destination; 40 minutes from Desert Junction | 2:10 p.m. | 71°F, cloudy, 10% precipitation probability, 8 mph wind |

The table is the normal-case base input. For **C2**, keep all base inputs but replace Route A’s Summit Pass forecast fields with **“Forecast unavailable”**; retain its 10:00 a.m. estimated arrival. For **C3**, keep the route and forecast records but remove the departure time, so the route-point forecasts cannot be aligned to clock arrival times. For **C4**, keep the route names, distances, and leg durations, change departure to **1:00 p.m.**, and use the following new fictional forecasts at the recalculated arrival times:

| Route and point | Leg from prior point | Calculated arrival | C4 mock forecast at arrival |
|---|---:|---|---|
| Route A — Summit Pass | 3 hours from origin | 4:00 p.m. | 50°F, clear, 5% precipitation probability, 7 mph wind |
| Route A — Pine Junction | 2 hours from Summit Pass | 6:00 p.m. | 55°F, clear, 4% precipitation probability, 5 mph wind |
| Route A — Destination | 1 hour 30 minutes from Pine Junction | 7:30 p.m. | 60°F, clear, 4% precipitation probability, 5 mph wind |
| Route B — Valley Crossing | 3 hours 30 minutes from origin | 4:30 p.m. | 70°F, cloudy, 10% precipitation probability, 8 mph wind |
| Route B — Desert Junction | 3 hours from Valley Crossing | 7:30 p.m. | 67°F, cloudy, 20% precipitation probability, 12 mph wind |
| Route B — Destination | 40 minutes from Desert Junction | 8:10 p.m. | 63°F, cloudy, 30% precipitation probability, 6 mph wind |

## 7. Acceptance cases

These cases specify expected behavior on fictional inputs; they are not executed software tests or evidence of real-world accuracy.

| Case | Input | Required behavior | What passing would not prove |
|---|---|---|---|
| **C1 — Normal** | Complete mock base input from Field 6. | Show both routes side by side with distance, total travel time, each point’s calculated arrival time, and the corresponding mock weather fields. Sort by total travel time, shortest first. Do not score overall preferability, recommend a route, or label either route safe or dangerous. | That either route exists, that estimates or forecasts are accurate, or that a real driver benefits from the comparison. |
| **C2 — Difficult** | Base input with Route A’s Summit Pass forecast unavailable. | Keep Route A’s 10:00 a.m. arrival visible, mark its forecast **unknown/unavailable**, and leave the remaining route data visible; do not copy a nearby forecast, interpolate, or hide the gap. | That missing real forecasts can be recovered or that displayed remaining forecasts are current. |
| **C3 — Invalid** | Route and forecast records are present, but departure time is missing. | Identify the missing departure time; do not invent a default time or show weather as matched to clock arrival times. Stop the weather comparison, but retain stop names and elapsed travel times. | That this case catches every invalid, incomplete, or ambiguous input. |
| **C4 — Changed departure time** | Same route names, distances, and leg durations as C1; departure changes to 1:00 p.m.; use the new fictional forecast fields in Field 6. | Calculate the new arrival times, display the C4 mock forecast associated with each same-row stop, and sort by total travel time, shortest first. Do not score overall preferability or recommend a route. | That other departure times, routes, estimates, or real forecasts are accurate. |

## 8. Unresolved assumptions

Label these **Open**:

- **Open — Need:** Drivers experience this planning difficulty often enough for the comparison to be useful; no driver evidence was supplied.
- **Open — Meaning:** What “harsh or dangerous weather” means to a given driver and how weather should be represented; no thresholds or risk model were chosen.
- **Open — Route data:** Where alternative routes, route points, distance, and estimated travel times would come from and how their accuracy would be checked.
- **Open — Forecast data:** Which weather source, forecast coverage, update frequency, timestamps, locations, and uncertainty information are appropriate.
- **Open — Timing:** How traffic, stops, delays, route changes, time zones, and daylight-saving changes affect arrival-time forecasts.
- **Open — User choice:** Which weather details and distance/time tradeoffs drivers need to compare; no user evaluation was conducted.
- **Open — Marketability:** Whether drivers would use or pay for a tool is not evaluated because marketability is outside the current purpose.

## 9. No-build comparison

**Manual alternative:** A driver could use a route-planning service to identify routes and estimated travel times, consult a weather source for locations and times along each route, and record the results in a personal table. This is a plausible comparison method, not a checked finding about the availability, completeness, or ease of any particular service.

**Chosen course-prototype contribution:** Build a local, one-page mock-data comparison that places route distance, estimated arrival times, and supplied mock weather details together. This is a decision to build the course prototype, not evidence of a software advantage: the manual process may be sufficient, and no source currently establishes that the prototype improves a real decision.

## 10. Source-to-requirement trace

| Requirement or boundary | Source or decision behind it | Evidence limit / status |
|---|---|---|
| Address route and weather comparison for long-distance driving. | Oakley’s stated problem framing. | User-supplied hypothesis; not independently verified. |
| Compare weather conditions at estimated arrival times across multiple routes. | Oakley’s stated difficulty and selected product behavior. | Human-selected scope; the route, ETA, and forecast data source is unknown. |
| Leave route choice with the driver. | Oakley’s explicit choice to compare options for the driver to choose. | Human design decision, not a measured user preference. |
| Display route distance, travel time, point arrival times, and the corresponding supplied weather fields. | Chosen prototype behavior, represented by the fictional cases in Fields 6–7. | Approved for the local course prototype; fields do not represent validated real-world data. |
| Mark missing forecasts unknown; do not infer hazard or recommend a route. | Chosen prototype boundary based on absent data sources and absent risk thresholds. | Approved for the local course prototype; no live-data behavior is specified. |
| Use only invented values in the course prototype. | Oakley’s stated mock-data scope and decision to build the course prototype. | Fictional cases do not validate real-world performance or demand. |
| Sort routes by total travel time, shortest first, to help people browse. | Oakley’s design decision recorded for the course prototype. | A browsing order by one measure does not establish overall preferability. |
| Support more than two routes in the longer-term product direction. | Oakley’s stated longer-term product direction. | Not tested or included in the two-route course prototype. |
| Do not evaluate marketability in this charter. | Oakley’s stated priority for this product. | Deliberate scope choice; adoption and willingness to pay remain unknown. |

## 11. Human decision and reason

**Decision recorded (2026-10-27, updated 2026-11-02):** Build a bounded local course prototype that compares the two supplied mock routes with calculated arrival times and associated invented weather values. Sort the displayed routes by total travel time, shortest first, to help people browse; this order does not claim overall preferability. The longer-term product direction is to support more than two supplied routes. The driver retains the route decision. No external source records were supplied, and marketability is not evaluated. This decision does not authorize live mapping, traffic, road-condition, or weather services; deployment; or reliance on the prototype for a real trip.

**Project lead’s review and authority:** Oakley, as the student author and decision owner, chose the to-build course-prototype route and the bounded mock-data scope recorded here. Oakley remains responsible for reviewing the 9.9 architecture and may revise the design or stop before a later build if the cases or requirements do not represent the intended comparison.

**Driver’s judgment and control:** The driver reviews the displayed route and forecast information, decides how to weigh weather against distance and travel time, and chooses whether to follow, change, or disregard a route. The tool does not decide what weather is acceptable, label a route safe, or make a trip decision; any real-world use would require the driver to consult current route and weather information from sources they choose.

## Revision record

- **2026-10-27:** Finalized the prior working draft for Assignment 9.9 and recorded Oakley’s decision to build a bounded local course prototype from invented mock data. The prior open question about whether to build the course prototype is resolved. Source gaps, user-need assumptions, real-data accuracy, demand, and real-trip suitability remain unknown.
- **2026-11-02:** Allowed a clearly labeled ascending sort by total travel time for browsing, while preserving the boundary against an overall preference ranking or route recommendation. Recorded support for more than two routes as a longer-term direction; the 9.9 prototype remains limited to its two mock routes. Added the student's C4 departure-time fixture and fictional forecast rows.

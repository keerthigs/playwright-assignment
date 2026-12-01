# Task 2 - Insights Overview (Overview Cards): Test Plan Strategy (STP) and Test Design (STD)

| | |
|---|---|
| **Feature** | Insights Overview (Overview Cards) - Conversations card in detail, other cards covered generically |
| **Document** | STP (sections 1-12) + STD (section 13: three example test cases) |
| **Status** | Draft v1.0 - based solely on the supplied feature specification and its two screenshots |

**Contents:** [1. Feature understanding](#1-feature-understanding) - [2. Assumptions](#2-assumptions) - [3. Open questions and spec issues](#3-open-questions-and-spec-issues) - [4. Objectives and scope](#4-objectives-and-scope) - [5. Test approach](#5-test-approach) - [6. Test design techniques](#6-test-design-techniques) - [7. Test data strategy](#7-test-data-strategy) - [8. Environments and tooling](#8-environments-and-tooling) - [9. Risk assessment](#9-risk-assessment) - [10. Entry and exit criteria](#10-entry-and-exit-criteria) - [11. Defect management and reporting](#11-defect-management-and-reporting) - [12. Requirements traceability](#12-requirements-traceability) - [13. Test Design (STD)](#13-test-design-std)

---

## 1. Feature understanding

**Purpose.** Give executives and managers one screen of KPI "cards" so they can understand the business without opening several reports.

**Behaviour, as I read the spec**

| # | Spec statement | What it means for testing |
|---|---|---|
| S1 | Cards present KPIs relevant to the card's headline | Each card shows the right KPIs, labels and units |
| S2 | Clicking a card's data redirects to the corresponding report | Navigation target is correct for every clickable element |
| S3 | A card has multiple info boxes (Conversations: **Total**, **Resolved**, **Individual customers**) | Each box is a separate calculation with its own trend |
| S4 | Info boxes follow the selected time frame (Today, Yesterday, Last 6 Days, Last 30 Days, This Month, Choose Date) and show a **trend vs. a comparison period** | Window arithmetic and trend arithmetic are the core logic and the highest-risk area |
| S5 | Calculation and aggregation happen **on demand** | No pre-computed cache: figures are always current, but performance and consistency under change become risks |
| S6 | Conversation data counts **active channels only** | A business filter applied to every conversation KPI and its trend |
| S7 | Total includes bots; Resolved includes reopened and re-closed conversations; Individual customers = quantity of individual customers | Precise counting rules that need explicit test data |
| S8 | Tooltips explain each KPI; clicking a tooltip also goes to the Conversations report | Tooltip text is verifiable; tooltip is also an interactive element (keyboard and a11y implications) |

**Comparison windows defined by the spec**

| Time frame | Current period | Compared against |
|---|---|---|
| Today | Today | Yesterday |
| Yesterday | Yesterday | The day before yesterday |
| Last 6 Days | "last 7 days" (see Q1) | The 7 days before it |
| Last 30 Days | Last 30 days | The 30 days before it |
| This Month | This month so far | The same period last month |
| Choose Date | Selected range | The same-length range immediately before it |

---

## 2. Assumptions

These are the assumptions I made so the plan and the test cases are concrete. Each one has a matching question in section 3, and any answer from Product changes the expected results of the affected tests.

| ID | Assumption |
|---|---|
| A1 | "Last 30 Days" = the 30 calendar days ending today (inclusive); the comparison period = the 30 days immediately before that. Same shape for the other rolling windows. |
| A2 | Trend % = (current - previous) / previous x 100, rounded to the nearest whole number, shown with an arrow and colour: up = green, down = red. |
| A3 | A conversation is counted in a period by its **creation** date, and "Resolved" counts a conversation **once** even if it was reopened and re-closed. |
| A4 | "Individual customers" = number of **distinct** customers who have at least one counted conversation in the period (bot conversations included). A customer on two channels counts once only if the product links the identities (see Q7). |
| A5 | "Active channels only" applies to the current **and** the comparison period, and is retroactive: deactivating a channel removes its historical conversations from the figures; reactivating restores them. |
| A6 | Day boundaries use the **account's time zone**, not the viewer's browser or UTC. |
| A7 | Clicking a KPI opens the Conversations report in the same tab with the selected time frame applied. |
| A8 | Only users with access to the Insights Overview and the Conversations report can use the card and its links. |
| A9 | The Overview opens on a default time frame that the PRD will define; tests never rely on the default - they always select the time frame explicitly. |

---

## 3. Open questions and spec issues

Findings from reviewing the spec itself (static testing). In a real project these go to Product / Dev **before** test design is finalised.

| ID | Type | Finding | Why it matters |
|---|---|---|---|
| Q1 | **Inconsistency** | "Last **6** Days" is described as "data from the last **7** days" and compared to "the 7 days before it". | Either the label or the description is wrong, or it means "today + 6 previous days". Off-by-one in every figure. |
| Q2 | Gap | "Resolved" is not defined by date. In the screenshot, Total is 1,543 (+12%) and Resolved is 1,243 (-13%): that implies the previous period had ~1,378 total but ~1,429 resolved, i.e. more resolved than total. | If real, Resolved is counted by **resolution** date while Total uses **creation** date. Different bases make Resolved/Total ratios misleading. |
| Q3 | Gap | "Today" is a partial day compared with a full "yesterday". | A trend like "-60%" at 9am is meaningless unless the comparison is same-time-of-day. |
| Q4 | Gap | Trend when the previous period is **0** (division by zero) and when both are 0. | Possible `NaN`, `Infinity`, `+∞%`, or a crash. Needs a defined display (for example "-" or "New"). |
| Q5 | Gap | "This Month" on the 31st vs. a 30-day (or 28-day) previous month; on the 1st of the month. | "Same period last month" has no clean mapping. |
| Q6 | Gap | "Choose Date": maximum range, future dates, start > end, single day, range beyond data retention. | Input validation and boundary behaviour. |
| Q7 | Gap | Are customers identified across channels (same person on WhatsApp and Webchat)? | Changes the "Individual customers" count and the expected values. |
| Q8 | Gap | Default time frame, and whether the selection persists across sessions or navigation. | Determines the initial state to assert. |
| Q9 | Gap | Does a click on "Resolved" or "Individual customers" open the report **pre-filtered** (status / distinct customers), or only the unfiltered Conversations report? Is the time frame carried over? | Defines the expected result of the navigation tests. |
| Q10 | Gap | Permissions and data scope: who sees the page, and does a manager see all teams or only their own? | Authorization tests and data-isolation expectations. |
| Q11 | Observation | In the screenshot the Productivity card shows a time-like unit ("hr") next to "Avg. resolved per agent". | Possible unit/label mismatch - clarify (outside the detailed scope, noted for the card owner). |
| Q12 | Observation | Tooltips are described as clickable. | Needs keyboard access, focus handling and a screen-reader name; hover-only tooltips would fail accessibility. |
| Q13 | Gap | Failure behaviour: if one card's aggregation fails or is slow, do the other cards still render? Is there a loading and an error state? | On-demand aggregation makes partial failure likely. |

---

## 4. Objectives and scope

**Objectives**

1. Confirm every KPI is **calculated correctly** for every time frame, including its trend.
2. Confirm the **active-channels-only** rule is applied everywhere, immediately.
3. Confirm **navigation** from KPIs and tooltips lands on the right report, and that the card and the report **agree** with each other.
4. Confirm the on-demand aggregation is **fast and stable enough** for the largest realistic tenant.
5. Confirm the page is **secure** (authorization, tenant isolation), **accessible** and **usable** across browsers and locales.

**In scope**: Conversations card (Total, Resolved, Individual customers, tooltips, trends), time-frame selector and all six options, card-to-report navigation, active-channel filtering, loading / empty / error states, non-functional checks listed in section 5. The framework generalises to the other cards, which are covered with the same techniques once their KPI definitions are available.

**Out of scope**: the correctness of the Conversations report itself (only its agreement with the card is tested here), channel integration internals (WhatsApp, Facebook, and so on), authentication, and data ingestion pipelines.

---

## 5. Test approach

The risk sits in the **calculation layer**, so most checking goes below the UI where it is cheaper, faster and more precise; the UI is verified for what only the UI can do.

| Level | Focus | Who / how |
|---|---|---|
| **Static review** | Spec review (section 3), review of the aggregation queries and of the time-window logic | QA + Dev, before coding is finished |
| **Unit** (Dev) | Window resolver (today / yesterday / last N / this month / custom, DST, month ends, leap years), trend function (rounding, zero previous), channel filter | Dev-owned; QA reviews the case list and contributes boundary data |
| **API / integration** (QA, automated) | The aggregation endpoint(s): every time frame x seeded dataset -> exact expected numbers; active-channel filter; authorization; tenant isolation; malformed or out-of-range parameters | Playwright `request` fixture or equivalent, against a seeded tenant; expected values come from an **independent oracle** (a SQL query written by QA, not a copy of the app's own logic) |
| **UI E2E** (QA, automated + manual) | Cards render, the selector works, values and trend colours/arrows are displayed from the data, navigation, tooltips, loading / empty / error states, responsive layout | Playwright + POM. Two modes: **mocked** API (deterministic UI behaviour, error states, slow responses - exactly the technique used in Task 1) and a thin **real-backend smoke** set |
| **Cross-source reconciliation** | Card figure == Conversations report total == oracle query, for the same time frame | Automated where possible; a manual spot-check each release |
| **Non-functional** | Performance, security, accessibility, compatibility, localisation | See below |
| **Exploratory** | Unscripted charters (time-zone change mid-session, rapid time-frame switching, data changing while the page is open) | Time-boxed sessions each release |

**Non-functional focus**

- **Performance** (on-demand aggregation is the top technical risk): response time of the aggregation call at p50/p95 for small, typical and largest tenants; behaviour when the user switches time frames rapidly (cancelled / superseded requests must not paint stale numbers); concurrent users; database load. Target numbers to be agreed with Product (for example p95 under 2 seconds at the 95th-percentile tenant).
- **Security**: role-based access to the page and to the data; **tenant isolation** (change the tenant / account id in the request and expect 403/404); parameter tampering (date ranges, SQL/script injection in the Choose Date inputs); no sensitive data in the URL or logs.
- **Accessibility** (WCAG 2.1 AA): keyboard operation of the selector, cards and tooltips; visible focus; trend not conveyed by colour alone (arrow + sign - good, verify); contrast of red/green on the card background; screen-reader names for the KPIs and tooltip triggers.
- **Compatibility**: latest Chrome, Edge, Firefox, Safari; common viewport sizes (the cards must reflow).
- **Localisation**: Hebrew (RTL) and English; number formatting (thousands separator), date formats in the Choose Date picker, long translated labels not truncating.

**Automation strategy**

- A **small, stable** automated pack: API calculation matrix (highest value per minute), UI smoke (render, switch time frames, navigate), and reconciliation. Run on every merge; the full UI + cross-browser pack nightly.
- Page Object Model and fixtures for the Overview page, plus a reusable API-mock for UI state tests - the same structure as the Task 1 framework.
- Tests never depend on "today's" real data: they seed relative to a controlled clock (section 7).
- Keep manual effort for what machines judge poorly: visual quality, usability of the tooltip and selector, exploratory work.

---

## 6. Test design techniques

| Technique | Applied to |
|---|---|
| **Equivalence partitioning** | Time frames (6 classes); conversation types (human, bot, resolved, open, reopened+re-closed); channel state (active / inactive); user roles |
| **Boundary value analysis** | First/last second of each period; midnight; start = end in Choose Date; month lengths 28/29/30/31; first and last day of the month; DST change days; ranges at the maximum allowed |
| **Decision table** | KPI result for combinations of {time frame} x {channel active / inactive} x {conversation human / bot} x {resolved / open / reopened} |
| **State transition** | Conversation lifecycle: open -> resolved -> reopened -> re-closed, and its effect on Resolved; channel lifecycle: active <-> inactive |
| **Pairwise / combinatorial** | Time frame x role x locale x browser for the UI matrix, to keep it small |
| **Invariants / metamorphic checks** | Card Total == report total; Total >= Resolved (when counted on the same basis); switching A -> B -> A returns the same numbers; the sum over disjoint time frames equals the union (for example Yesterday + Today vs. a custom 2-day range) |
| **Risk-based prioritisation** | Section 9 decides depth; calculation and the active-channel rule get the most coverage |
| **Exploratory charters** | Time-zone and clock changes, rapid interaction, live data changes |

---

## 7. Test data strategy

Correct KPIs can only be verified against **known** data, so data is the foundation of this plan.

1. **Deterministic seeded datasets** created by a script (not by clicking through the product), with timestamps generated **relative to a controllable "now"** so "Last 30 Days" is reproducible any day. Datasets are described as recipes (counts per window, per channel, per type) so expected values are computed once and reviewed.
2. **Dataset catalogue** (examples used in the STD):
   - `DS-01` baseline: two 30-day windows with known totals, resolved (including reopened and re-closed), bots, and distinct customers.
   - `DS-02` multi-channel: DS-01 split over three channels, one of which the test deactivates.
   - `DS-03` boundaries: conversations at 23:59:59 / 00:00:00 around every window edge, in two time zones, across a DST change and a month end.
   - `DS-04` empty / zero: no data in the current window; no data in the previous window; both empty.
   - `DS-05` volume: the largest realistic tenant (anonymised production-shaped data) for performance.
3. **Independent oracle**: each expected number is derived by QA with a separate SQL query (or from the recipe arithmetic), never by calling the product's own code.
4. **Isolation**: every automated test owns its tenant or namespace (parallel-safe); tests that mutate state (deactivating a channel) restore it in teardown.
5. **Privacy**: no real customer data outside production; volume data is anonymised or synthetic.

---

## 8. Environments and tooling

| Need | Choice |
|---|---|
| Environments | Dev (unit/API), **QA/Staging with a production-like database** for performance and reconciliation, and a controllable clock (or a settable "now") for boundary tests |
| UI + API automation | Playwright with TypeScript (Task 1 framework), `request` fixture for the API layer |
| Performance | k6 or JMeter against the aggregation endpoint; browser timing through Playwright traces |
| Accessibility | `@axe-core/playwright` for automated checks + manual keyboard and screen-reader pass |
| Cross-browser | Playwright projects (Chromium, Firefox, WebKit) + a manual pass on real Safari |
| CI | GitHub Actions (or the team's CI): API + smoke on every PR, full pack nightly; HTML + JUnit reports published |
| Test management | Cases and results tracked in the team's tool (Jira/Xray/TestRail), linked to the requirement IDs in section 12 |

---

## 9. Risk assessment

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Wrong window / trend arithmetic (off-by-one, partial period, month ends, DST, time zone) | High | High | Unit + API matrix with boundary data; resolve Q1, Q3, Q5, A6 |
| R2 | Inactive-channel data leaks into a KPI or into **one** of the two compared periods | Medium | High | Decision-table coverage; reconcile card vs. report; test both windows |
| R3 | Ambiguous KPI definitions (Resolved, Individual customers) produce "correct" but unexpected numbers | High | High | Q2, Q7; agree definitions in writing; document them in tooltips |
| R4 | On-demand aggregation is slow or heavy for large tenants; rapid switching causes stale paint | Medium | High | Performance tests on DS-05; test cancel/superseded requests; propose caching or limits if targets fail |
| R5 | Card and Conversations report disagree | Medium | High | Automated reconciliation on every build |
| R6 | Authorization or tenant-isolation flaw exposes another account's metrics | Low | Very high | API-level negative tests; security review |
| R7 | Division-by-zero and empty-state rendering (`NaN`, `Infinity`, broken layout) | Medium | Medium | DS-04; Q4 |
| R8 | Partial failure: one card errors and blanks the page | Medium | Medium | Mocked-API UI tests for error / slow / empty per card |
| R9 | Accessibility of clickable tooltips and the selector | Medium | Medium | Axe + manual keyboard pass |
| R10 | Locale / RTL / number-format defects | Medium | Medium | Locale matrix on the smoke pack |

---

## 10. Entry and exit criteria

**Entry**: spec reviewed and Q1-Q9 answered or consciously assumed; build deployed to QA with the seed scripts and controllable clock; unit tests green; test data catalogue ready.

**Exit** (release candidate):
- 100% of the P1 cases executed and passed; no open **Critical/High** defects; Medium defects have an agreed plan.
- Calculation matrix: every time frame x every KPI verified against the oracle with zero mismatches.
- Card == report reconciliation green.
- Performance targets met on DS-05, or a signed-off exception.
- Accessibility: no critical axe violations; keyboard path verified.
- Automated smoke pack stable (no unexplained flakes) on the release branch.

**Suspension**: stop and escalate if the build is unusable (page does not load, aggregation errors on every request), if the seed data cannot be loaded, or if a requirement change invalidates more than ~20% of the cases.

---

## 11. Defect management and reporting

- **Severity**: *Critical* - wrong numbers shown for a primary KPI, data leak across tenants, page unusable; *High* - wrong trend, wrong navigation, inactive-channel data counted; *Medium* - incorrect tooltip text, empty-state or locale defects; *Low* - cosmetic.
- Each defect carries: time frame, dataset id, expected vs. actual number, the oracle query, build id, screenshot or trace.
- **Reporting**: per cycle - execution vs. plan, pass rate by area (calculation / filter / navigation / non-functional), defects by severity and by root cause (spec gap vs. code), open risks, and the state of the open questions. Automation reports (HTML + JUnit) are attached to every build.

---

## 12. Requirements traceability

| Spec item | Covered by (test areas) | STD |
|---|---|---|
| S1 KPIs per card headline | UI render checks, label/unit checks | TC-01 |
| S2 Click -> corresponding report | Navigation tests, report reconciliation | **TC-03** |
| S3 Info boxes per card | UI render + per-KPI calculation matrix | TC-01 |
| S4 Time frame + trend | Window/trend matrix, boundaries (DS-03), zero cases (DS-04) | **TC-01** |
| S5 On-demand aggregation | Freshness test, performance, rapid switching, concurrency | TC-02 (freshness) |
| S6 Active channels only | Decision table, deactivate/reactivate, both windows | **TC-02** |
| S7 Counting rules (bots, reopened, distinct) | Dataset recipes, oracle queries | TC-01, TC-02 |
| S8 Tooltips | Text verification, click, keyboard access | TC-01 (text), TC-03 (click) |

**Further cases the plan would add** (not designed in detail here): each of the other five time frames; boundary cases around midnight, month end and DST (DS-03); zero / empty states (DS-04); Choose Date validation (start > end, future, single day, max range); role and tenant-isolation checks; rapid time-frame switching; slow / failed aggregation with the mocked API; RTL and number formats; keyboard-only operation.

---

## 13. Test Design (STD)

Three example cases chosen for risk: the core calculation (TC-01), the unique business rule (TC-02), and the navigation / reconciliation requirement (TC-03). Readers are assumed to know the system, so UI paths are given briefly. Expected values are computed from the dataset recipes below. Where a result depends on an assumption, the assumption id is shown in brackets.

### 13.1 Dataset recipes used by the cases

All conversations are created **and** resolved inside the same period, so the Q2 ambiguity (resolved by creation date vs. resolution date) does not affect these cases. Time is the account time zone (A6). "Current" = Last 30 Days, "Previous" = the 30 days before that (A1).

**DS-01 baseline (all channels active)**

| Measure | Current | Previous | Expected trend (A2) |
|---|---|---|---|
| Total conversations (incl. bots) | **50** (45 human + 5 bot) | 45 | (50-45)/45 = +11.1% -> **▲ +11%** (green) |
| Resolved | **36** (33 resolved once + 3 reopened and re-closed, each counted once - A3) | 40 | (36-40)/40 = -10.0% -> **▼ -10%** (red) |
| Individual customers | **22** | 18 | (22-18)/18 = +22.2% -> **▲ +22%** (green) |

Extra "noise" rows that must **not** be counted: 6 conversations created 61-90 days ago (outside both windows).

**DS-02 = DS-01 split across three channels**

| Channel | State at start | Current: Total / Resolved / Customers | Previous: Total / Resolved / Customers |
|---|---|---|---|
| WhatsApp | Active | 20 (2 bot) / 14 / 8 | 18 / 16 / 7 |
| Webchat | Active | 18 (2 bot) / 13 / 9 | 17 / 14 / 7 |
| Facebook Messenger | Active (the test deactivates it) | 12 (1 bot) / 9 / 5 | 10 / 10 / 4 |
| **All three** | | **50 / 36 / 22** | **45 / 40 / 18** |

No customer appears on more than one channel in this dataset (avoids Q7).

**Expected figures with Messenger inactive** (A5: removed from current and previous)

| Measure | Current | Previous | Expected trend |
|---|---|---|---|
| Total | 50-12 = **38** | 45-10 = 35 | (38-35)/35 = +8.57% -> **▲ +9%** |
| Resolved | 36-9 = **27** | 40-10 = 30 | (27-30)/30 = -10.0% -> **▼ -10%** |
| Individual customers | 22-5 = **17** | 18-4 = 14 | (17-14)/14 = +21.43% -> **▲ +21%** |

None of the percentages lies near x.5, so the rounding mode (A2) does not change any expected value.

---

### TC-01 - Conversations card shows correct KPIs and trends for "Last 30 Days"

| Field | Value |
|---|---|
| **ID / Priority** | TC-01 / P1 |
| **Type** | Functional, calculation correctness (UI + data reconciliation) |
| **Covers** | S1, S3, S4, S7, S8 |
| **Objective** | Verify that, for the Last 30 Days time frame, each info box shows the right value, trend arrow, sign and colour, and that tooltips use the specified text. |
| **Automation candidate** | Yes - the numeric part as an API test against the oracle; the display part as a Playwright UI test |
| **Preconditions** | 1. Tenant seeded with **DS-01**, all channels active. 2. User "Manager" with access to Insights > Overview. 3. Account time zone and "now" known to the tester (dataset timestamps are relative to it). |
| **Test data** | DS-01 expected values (section 13.1). Oracle: SQL counting conversations per window, on active channels. |

| Step | Action | Expected result |
|---|---|---|
| 1 | Log in as Manager and open **Insights > Overview**. | Page loads without error. The **Conversations** card is visible with the info boxes **Total**, **Resolved**, **Individual customers**. |
| 2 | Open the time-frame selector. | Options are listed: Today, Yesterday, Last 6 Days, Last 30 Days, This Month, Choose Date. |
| 3 | Select **Last 30 Days**. | Selector shows "Last 30 Days". Card figures refresh for the new time frame (loading state, if any, ends; no error). |
| 4 | Read the **Total** box. | **50**, trend **▲ +11%** in green. |
| 5 | Read the **Resolved** box. | **36**, trend **▼ -10%** in red. |
| 6 | Read the **Individual customers** box. | **22**, trend **▲ +22%** in green. |
| 7 | Hover each info box's tooltip (and focus it with the keyboard). | Tooltip texts match the spec exactly: *Total - Total conversations (including bots)*; *Resolved - Total resolved conversations (including reopened & reclosed conversations)*; *Individual customers - Quantity of individual customers*. |
| 8 | Run the oracle query for both 30-day windows. | Oracle results equal the on-screen values for all three KPIs and all three trends. |
| 9 | Switch to **Last 6 Days**, then back to **Last 30 Days**. | The second Last-30-Days view shows **exactly** the values from steps 4-6 (consistent, repeatable on-demand calculation). The 6-day figures differ from the 30-day ones and are not asserted here (see Q1). |

**Post-condition**: none (read-only; no data changed).
**Notes**: the 6 noise conversations older than 60 days prove window boundaries; if Product decides "Resolved" counts each re-closure separately (A3), expected Resolved changes to the recomputed value and the trend with it.

---

### TC-02 - Only active channels are included in the Conversations KPIs

| Field | Value |
|---|---|
| **ID / Priority** | TC-02 / P1 |
| **Type** | Functional, business rule (decision-table driven), also checks on-demand freshness |
| **Covers** | S5, S6, S7 |
| **Objective** | Verify that deactivating a channel immediately removes its conversations from all three KPIs **and from their trends**, and that reactivating it restores them (the rule is retroactive and non-destructive). |
| **Automation candidate** | Yes - API-level (toggle channel, call the aggregation, assert) with a thin UI check |
| **Preconditions** | 1. Tenant seeded with **DS-02**, all three channels active. 2. A user able to change channel status (Admin) and a Manager with access to Insights > Overview (can be the same user). 3. No other session is changing data for this tenant. |
| **Test data** | DS-02 expected values for "all active" and for "Messenger inactive" (section 13.1). |

| Step | Action | Expected result |
|---|---|---|
| 1 | Open **Insights > Overview** and select **Last 30 Days**. | Baseline: **Total 50 ▲ +11%**, **Resolved 36 ▼ -10%**, **Individual customers 22 ▲ +22%**. |
| 2 | As Admin, **deactivate the Facebook Messenger** channel (channel settings). | The channel is shown as inactive; no error. |
| 3 | Return to **Insights > Overview**, select **Last 30 Days** (reload the page; do **not** wait or clear any cache). | The new figures are shown **immediately**: **Total 38 ▲ +9%**, **Resolved 27 ▼ -10%**, **Individual customers 17 ▲ +21%**. (Proves on-demand aggregation, with no stale values.) |
| 4 | Verify that the trend was recalculated from **active channels in both periods**. | Trends equal those computed from 38 vs. 35, 27 vs. 30, 17 vs. 14 - **not** from the new current value vs. the old previous value (that would give 38 vs. 45 = -16%). |
| 5 | Run the oracle query with `channel.active = true`. | Oracle equals the on-screen values for all KPIs and trends. |
| 6 | Reactivate **Facebook Messenger**, reload the Overview, select **Last 30 Days**. | Original baseline returns exactly: **50 / 36 / 22** with **+11% / -10% / +22%** (deactivation was non-destructive). |
| 7 | *Boundary:* deactivate **all three** channels, reload the Overview, select Last 30 Days. | All KPIs show **0**. No `NaN`, `Infinity`, empty boxes or JavaScript errors; the trend follows the product's agreed zero-state rule (Q4). |

**Post-condition**: restore all three channels to Active (also done in automated teardown).
**Notes**: if the product links customers across channels (Q7), the Individual-customers expectations must be recomputed with the overlap.

---

### TC-03 - Clicking a KPI or a tooltip opens the Conversations report, consistent with the card

| Field | Value |
|---|---|
| **ID / Priority** | TC-03 / P1 |
| **Type** | Functional, navigation + cross-source reconciliation |
| **Covers** | S2, S8 (tooltip click) |
| **Objective** | Verify that every clickable element of the Conversations card redirects to the Conversations report, that the selected time frame travels with the user (A7), and that the report's figures agree with the card. |
| **Automation candidate** | Yes - UI test (Playwright) asserting URL/heading, applied date filter and the report total |
| **Preconditions** | 1. Tenant seeded with **DS-01**, all channels active. 2. Manager with access to **both** Insights > Overview and the Conversations report (A8). |
| **Test data** | DS-01: Total 50, Resolved 36, Individual customers 22 for Last 30 Days. |

| Step | Action | Expected result |
|---|---|---|
| 1 | Open **Insights > Overview**, select **Last 30 Days**; note Total / Resolved / Individual customers. | **50 / 36 / 22**. |
| 2 | Click the **Total** value. | The browser goes to the **Conversations report** (same tab, A7). The report's date filter shows the **Last 30 days** range matching the card's window. Report total conversations = **50** (bots included). |
| 3 | Use the browser **Back** button. | Returns to Overview with no error. Record whether Last 30 Days is preserved (Q8) - the card must again show **50 / 36 / 22** after selecting it. |
| 4 | Click the **Resolved** value. | Conversations report opens with the same date range. Per Q9, expect the Resolved filter applied and a total of **36**; if Product defines it as unfiltered, expect 50 - in either case the numbers must match the agreed definition. |
| 5 | Back, then click the **Individual customers** value. | Conversations report opens with the same date range; distinct customers in the report = **22**. |
| 6 | Back; hover the info icon of **Total** to show its tooltip, then **click the tooltip**. | Tooltip shows the specified text, and clicking it also opens the **Conversations report** (spec S8). |
| 7 | Back; focus the tooltip using the **keyboard** and press Enter. | Same navigation as step 6 (keyboard parity, Q12). |
| 8 | In the report, confirm there are **no conversations from inactive channels** and none outside the 30-day window. | Report contents agree with the active-channel rule and the time frame (consistent with TC-02). |

**Post-condition**: none.
**Notes**: steps 4 and 5 depend on Q9; the test is written to the stated assumption and flags a spec question rather than silently passing. A permission variant (a user without access to the Conversations report clicking a KPI) is a separate case once Q10 is answered.

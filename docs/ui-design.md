# UI design plan (v3) — written with the frontend-design skill

## Subject, audience, job
- **Subject:** a rooftop-solar installer's sales desk in Navi Mumbai. The team's world: kW and kWp, roof area, site surveys, MSEDCL net-metering, PM Surya Ghar subsidy, monocrystalline panels (deep blue cells with silver busbars), the sun.
- **Audience:** 2–10 sales staff and one owner-admin. Staff work from phones on site and from an office desktop for quotations. Customer names may be written in Marathi/Hindi (Devanagari).
- **Primary job:** "Who do I call today, and what is each deal worth?" Then: produce a quotation the customer trusts.

## Tokens
| Name | Hex | Role |
|---|---|---|
| Cell | `#1B2A4A` | Deep PV-cell blue: navigation rail, primary buttons, headings on documents |
| Ink | `#1A1F2B` | Body text |
| Daylight | `#F5F7FA` | Page background |
| Busbar | `#D5DBE3` | Lines, borders, dividers (hairlines carry structure instead of boxes) |
| Marigold | `#F0A500` | The sun: the single accent. Today / current step / focus ring / the mark |
| Leaf | `#1E7F4F` | Won / success state (status only, always with a label) |
| Brick | `#B83A2E` | Overdue / destructive (status only, always with a label) |

**Type**
- **Mukta** (Ek Type, a Mumbai foundry) for all interface text. It is a humanist sans with full Devanagari, so Marathi and Hindi names render properly.
- **Barlow Semi Condensed** for headings, figures and the dashboard headline. It is a DIN-like engineering face that echoes meter readouts and electrical drawings, and its tabular figures are used for money and kW.
- **Scale:** 13 / 14 / 16 / 20 / 26 / 40 px.
- **Labels:** sentence case, never ALL CAPS.

## Layout
```
┌──────┬──────────────────────────────────────────────────────────────┐
│ RAIL │ Thursday, 3 December                    [New quotation][Lead]│
│ PV   │ 112 kW is in play across 7 open leads.                       │  ← typographic headline (Barlow 40)
│ grid │ Won this year: ₹5,05,000 from 2 systems.                     │
│ tex- │──────────────────────────────────────────────────────────────│
│ ture │ Today (agenda)                  │ Pipeline by stage, in kW   │
│      │  5:00 pm  Vikram Shah   call    │  New lead   ▇▇▇   8 kW  2  │
│ nav  │  overdue  Mahesh Gawde  brochure│  Contacted  ▇▇   11 kW  2  │
│      │──────────────────────────────────────────────────────────────│
│ me   │ Quotations issued per month     │ (bills when enabled)       │
└──────┴──────────────────────────────────────────────────────────────┘
```
- Left-aligned everywhere. Content is grouped by whitespace and hairline rules, not by wrapping every section in an identical card.
- White surfaces are used only where something is interactive or tabular: tables, forms and the board cards.
- Radius follows hierarchy: 4px on inputs and chips, 8px on cards, round only on avatars.
- **Stage is a sequence**, so it is shown as a 6-segment progress meter (filled segments = how far the deal has come) next to the stage name. This is the one place a sequence device is used. Won fills in Leaf. Lost is hollow with Brick text.
- **Board columns** show the stage name, the count and the total kW, so the pipeline reads in the unit the business sells.

## Principles
1. **Speak solar.** kW leads, rupees follow. Headlines are sentences a sales manager would say.
2. **One bold thing.** The navigation rail is a solar panel: deep Cell blue with a faint silver busbar grid, and a Marigold sun mark. Everything else stays quiet.
3. **Structure is information.** No decorative eyebrows, no ALL-CAPS labels, no "A · B · C" strings, no arrows on buttons. Dividers separate real groups.
4. **Quality floor.** Visible keyboard focus (Marigold ring), reduced motion respected, WCAG AA contrast, works from 360px phones up.

## Review against the generic defaults (what I changed and why)
- **First draft was a dark green sidebar with green buttons and a card around every block.** That is the "SaaS card kit". I changed to hairline-separated sections with white surfaces only where you act or scan, and moved the colour into the subject's own material (PV-cell blue).
- **Considered "big number + small label" KPI tiles for the dashboard.** That is the default treatment. I replaced them with a typographic headline sentence in kW and rupees, followed by the daily agenda, which is the screen's real job.
- **Considered Inter or the system font.** Default. I chose Mukta for Devanagari support and its Mumbai origin, and Barlow Semi Condensed for engineering-style figures.
- **Considered multicolour stage badges.** Rainbow identity for an ordered sequence is wrong. I replaced them with a progress meter, which encodes the order.
- **Removed** uppercase table headers and labels, middle-dot meta strings, and arrow suffixes.

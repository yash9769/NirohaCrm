# UI design plan (v5: "Bright solar")

Direction chosen by the user after the greige/black v4 was rejected. Their feedback: colours too dull, icon-only menu unclear, too plain and empty. Chosen direction: **Bright solar** (white and light page, vivid solar orange/amber, deep navy text, full labelled left menu, bold cards and big numbers).

## Subject, audience, job
- Rooftop-solar sales desk in Navi Mumbai. 2 to 10 staff and an owner-admin; about half the use is on phones, half on PCs.
- Job: "Who do I call today, and what is each deal worth?" Then: produce a quotation the customer trusts.

## Tokens
| Name | Hex | Role |
|---|---|---|
| Night | `#0B1B3A` | Text, sidebar, active chips (deep navy, like a sky just after sunset) |
| Sun | `#FFB020` | Primary action, active menu item, chart bars (amber) |
| Horizon | `#FF7A1A` | End of the sun gradient (hero banner, bars, logo) |
| Sky | `#2F7BF6` | Focus ring, links, secondary chart colour |
| Daylight | `#F3F6FC` | Page background (cool light) |
| Card | `#FFFFFF` | Cards and forms |
| Leaf | `#0E8A4F` | Won, success, positive trends |
| Brick | `#C62D2D` | Overdue, lost, destructive |

Type: **Mukta** (Devanagari support, self-hosted), 600/700 for headings and figures, tabular numbers for money.

## Layout
```
┌─────────────┬─────────────────────────────────────────────────────┐
│ ☀ Niroha    │ [ Search everything…              ] [＋ New lead]    │
│ Solar CRM   │ ┌─────────────────────────────────────────────────┐ │
│             │ │  SUNRISE HERO: Hello Asha!            ☀ rays    │ │  ← the one bold thing
│ ▣ Dashboard │ │  99.5 kW in play · ₹5.05L won · 7 open leads    │ │
│ ▽ Leads     │ │  [New quotation] [New lead]                     │ │
│ ◔ Customers │ └─────────────────────────────────────────────────┘ │
│ ▤ Quotations│ [Open leads] [Quotes this month] [Won] [Follow-ups] │  ← gradient icon tiles
│ ▢ Catalog   │ [ Pipeline columns (amber→orange) ][ Donut ]        │
│  ─────────  │ [ Recently won ][ Follow-ups today ]                │
│ ⚙ Settings  │                                                     │
│ AK Asha  ⏻  │                                                     │
└─────────────┴─────────────────────────────────────────────────────┘
```
- **Desktop ≥1100px:** full left menu with labels. **861–1099px:** icon rail with tooltips. **≤860px:** top bar plus floating bottom bar, drawer for the rest.
- Cards are white with a soft navy-tinted shadow and 18px radius. Primary buttons are amber with navy text (contrast 9:1). Secondary buttons are white with a navy outline.

## Principles
1. **One bold thing:** the sunrise hero (navy to horizon amber, with sun and rays). Everything else is quiet and disciplined.
2. **Colour carries meaning:** amber = action, green = won, red = overdue or lost, blue = information. Stages get their own colour dot so the board is scannable.
3. **Rich, not busy:** gradient icon tiles, bars with a sheen, a donut, mini sparklines, illustrated empty states.
4. **Quality floor:** AA contrast (checked by script), visible focus, reduced-motion respected, every control 44px on phones (layout audit).

## Review against the generic defaults (what I changed and why)
- First draft was "navy sidebar + orange accent + white cards", the SaaS default. Moved the distinctiveness into the subject: the sunrise hero with rays, the amber-to-horizon gradient used only for sun things (hero, bars, logo), and a sun-arc empty state.
- Dropped all-caps labels, middle-dot strings, and uniform card grids: hero is wide, stat tiles are compact, lists are rows not cards.
- Gradients are limited to three places (hero, icon tiles, bars), each tied to the sun idea, not used as decoration elsewhere.

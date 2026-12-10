# Faultline design direction C (quiet ledger)

Replaces direction B. Drawn from two references Iyke chose:

- **Benji Taylor, "Family Values"** (benji.org/family-values): an off-white page, small confident type, plain-text headings with a hairline, soft grey containers, and the Family wallet's principles of simplicity, fluidity and delight.
- **Trackline**, a task dashboard: white cards with a hairline border on a light grey canvas, inset rows, small square colour markers instead of tags, icon tiles, and a quiet footer strip on cards.

Part B of the build prompt still governs **content, copy, journey, data and accessibility**. Where B12 and this file disagree on looks, this file wins.

## Rules

1. **No pills.** Status and kind labels are plain text in the label colour, with an 8px square marker (2px radius). Tags, chips and capsule badges are not used. Buttons are rounded rectangles (12px), not capsules.
2. **One card style.** White, 1px `#E9E9E6` border, 16px radius, shadow `0 1px 2px rgba(17,17,17,.04)`. The aside ("Next", "What you can do") is the same card; it is set apart by its heading and rules, not by colour.
3. **Small, steady type.** Satoshi, body 14px at weight 460 with −0.006em tracking. Headings are medium weight (560), never light. Page titles are 34px. Big figures are 60px at weight 500.
4. **Headings rule off.** A section heading outside a card is followed by a hairline (`.section-rule`).
5. **Colour carries meaning only.** Ink `#111`, with greys for the rest. Coral is a premium or a warning, blue is a discount, and green is a confirmed or positive state. Price lines are ink, not green.

## Tokens

| Role | Value |
|---|---|
| Canvas | `#F4F4F2` (flat) |
| Card | `#FFFFFF`, border `#E9E9E6` |
| Fill (inactive, foot strips, inset rows) | `#F6F6F4` |
| Ink / Ink 2 / Ink 3 | `#111111` / `#4E4E4B` / `#6E6E6A` (Ink 3 passes AA on white and on the canvas) |
| Green | `#1F9D5C`, tint `#E7F6EE`, text `#157046` |
| Coral | `#E5603A`, map steps `#F6C2AE` / `#EE9070` / `#E5603A`, tint `#FDF0EB`, text `#B2431F` |
| Blue | `#3B7DDD`, map fill `#9CC0EE`, tint `#EDF3FC`, text `#1F5CB5` |
| Map land / borders / graticule | `#E4E4E0` / white / `#E2E2DE` |
| Neutral bars | `#D4D4CF` |
| Radii | cards 16px, trays 14px, buttons and tabs 10–12px, markers 2px |

## Interaction (from "Family Values")

- **Simplicity through gradual revelation.** Keep the essentials in view and reveal the rest when it becomes relevant. Examples: "Worth a look" shows at most six signals (three bursts, two rifts, the widest lasting rift). The exchange page shows gap, total costs and net, and puts each cost behind "See each cost".
- **Trays for short-lived steps.** Review, confirmation, result and error each open as a tray in place, over the context they belong to (`components/Tray.tsx`). Every tray has a title and one icon that closes it or goes back. Consecutive trays differ in height, so each step reads as a new place. Long-lived content stays on the page.
- **Fluidity.** Motion explains a change of place or state, and nothing else. Heights ease between steps (`AutoHeight`). Labels change in place: the shared start stays still and only the new ending moves in (`MorphText`, as in "Add to watchlist" to "Remove from watchlist"). Text that doesn't change doesn't move.
- **Delight through selective emphasis.** Reserve small rewards for rare, earned moments: a check that draws itself when a swap lands, an alert is set or a receipt matches. Frequent actions stay plain. Going over the 5 SOL cap gets a plain, friendly note, not an error.
- **Reduced motion** turns every animation off. Focus moves to a tray's title when it opens.

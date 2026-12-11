# Faultline design direction B (soft dashboard)

This replaces the "survey-sheet" look from the first design pass. It is drawn from two references:
a soft sage-green care dashboard (frosted cards, light oversized numerals, dark pill buttons, one
coloured detail panel) and a clean fintech overview (card grid, sparklines, map with pins, compact
tables). Reference mockup: `home.html`, screenshot `home-1440.png` (both in this folder).

Everything in Part B of the build prompt about **content, copy, journey, data and accessibility
still holds**. Only the visual layer changes. Where B12 and this file disagree on looks, this file wins.

## Tokens (replace the B12 token table)

| Role | Value |
|---|---|
| Canvas | `#E7ECE9`, with a soft radial highlight `#F4F7F5` behind the top of the page |
| Card | `rgba(251,252,251,.82)`, 1px border `rgba(255,255,255,.95)`, `backdrop-filter: blur(14px)` |
| Card shadow | `0 1px 2px rgba(22,32,27,.04), 0 10px 30px rgba(22,32,27,.06)` |
| Ink / Ink 2 / Ink 3 | `#1A1F1D` / `#46504B` / `#7A847F` |
| Rule | `#DFE5E1` |
| Fill (inactive segments) | `#EEF2EF` |
| Seismograph green | `#3E6B57`, tint `#DCE8E0`, text on tint `#2C5242` |
| Premium coral | `#D9603B`, steps `#F1B9A4` / `#E88E6E` / `#D9603B`, tint `#F7E1D8`, text `#A2421F` |
| Discount blue | `#3D72A6`, map fill `#8DB0D3`, tint `#DCE6F1` |
| Detail panel | `linear-gradient(165deg, #7C9886, #4E6C5A)`, white text, plus a faint white radial glow top right |
| Map land / borders | `#D9E1DC` / `#F6F8F7` (white hairline), graticule `#D3DCD7` dotted |
| Neutral bars | `#C8D0CB` |
| "Now" marker | coral `#D9603B` |
| Radii | cards 22px, detail panel 26px, logo tile 12px, everything clickable is a full pill (999px) |

## Type (replace the B12 type table)

Font: Satoshi from Fontshare (weights 300, 400, 500, 700, or the variable file), fallback system-ui.
The ITF Free Font License allows self-hosting on our own site but forbids redistributing the files
through a repository, so the files are never committed: `pnpm fonts:fetch` downloads them into a
gitignored folder before the build. Tabular numerals everywhere,
real minus sign for negatives.

| Element | Size | Weight | Notes |
|---|---|---|---|
| Brand | 19px | 600 | letter-spacing −0.02em |
| Header vitals | 34px | 300 | label 12px Ink 3 above |
| Briefing h1 (home) | 30px / 1.2 | 400 | second clause in Ink 3 |
| Page titles (signal, market) | 40px / 1.1 | 300 | letter-spacing −0.03em |
| Big values on cards | 52px | 300 | letter-spacing −0.035em |
| Big values on signal and market pages | 72px | 300 | same |
| Card titles | 16px | 600 | |
| Body | 14px / 1.45 | 400 | secondary lines 13–13.5px Ink 2 |
| Labels, meta | 12px | 400–500 | Ink 3. Sentence case. |

Big numbers are light, not heavy. That is the main contrast with the old direction.

## Components

- **Header.** Dark logo tile, wordmark, then a strip of four light "vitals" (launches today, launch rate,
  bursts in the last hour, rifts open), then round icon buttons (search, alerts) and a dark
  "Connect wallet" pill. On signal and market pages the vitals show that signal's headline numbers.
- **Nav.** A frosted segmented pill; the current item is a dark filled pill.
- **Journey bar.** A frosted pill with five steps joined by short hairlines. Each step is a numbered
  circle plus label. Current: white chip, dark filled circle, bold label. Done: outlined circle,
  link. Later: Ink 3, no link. Phone: the one-line version from B12 over five thin segments.
- **Signal cards (Worth a look).** Tinted kind pill with a dot, time on the right, title 20px, big
  light value, one "why" line, dark pill primary + white pill "Watch", receipt line under a hairline.
- **Detail panel.** One sage-gradient panel per screen, on the right: the newest or selected signal on
  home, the receipt and scoring on signal pages, "What you can do" on market pages. White line
  chart with a dark value tag on the last point, a full-width dark pill and a round dark icon button.
- **Charts.** Hand-drawn SVG. Line charts: 2px white or ink line with a 16% area fill, dashed
  comparison line. The seismograph is rounded vertical bars (neutral grey, green in bursts) with
  frosted pill flags on dashed pick lines and a coral "now" line. Stat strips sit under charts,
  split by hairlines (as in the fintech reference).
- **Map.** Equal Earth, flat land, white borders. Countries with a premium fill in the coral steps,
  discounts in blue. Each country gets a dot with a soft halo, and the top rifts get a white pill
  label ("Argentina +4.1%"). The old sawtooth and ball-and-bar fault symbols are dropped; the
  sign on every value and the two dot colours plus the legend carry the meaning. Labels flip to
  the left of the dot near the right edge and never overlap.
- **Tables.** No outer border, 12px Ink 3 header, hairline rows, result in weight 500 with the
  margin of error in Ink 3 beside it.
- **Focus.** 2px green `#3E6B57` outline, 2px offset.
- **Sample data badge.** Pale yellow pill in the header, `#FFF4D6` on `#7A5A00`.

## Status

These changes are already folded into `docs/faultline-build-prompt.md` (B0, B4, B12, B20).

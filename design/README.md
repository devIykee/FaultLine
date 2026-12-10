# Faultline design reference

**The look changed.** Direction B in `direction-b/` (soft sage dashboard, Satoshi) replaces the colours, type and decoration described below. The mockups and screenshots here still define layout, content, copy and the journey.

Approved mockups for Faultline, made before the build. They live in the repo as `design/`, and the build prompt points Claude Code here.

The screens follow one journey: discover, investigate, connect, evaluate, act. Steps 2 and 3 share the signal page; steps 4 and 5 share the market page.

## What's inside

| Path | Journey step | What it is |
|---|---|---|
| `mockups/home.html` | 1 Discover | Briefing line, "Worth a look", the price-gap map and the launch seismograph |
| `mockups/burst.html` | 2 and 3 | One launch burst, then "Where it trades": the original and copycat pools since detection |
| `mockups/market.html` | 4 and 5 | The original token's market: price since launch, safety, bonding curve, how the call will be scored, and Trade / Watch / Alert |
| `mockups/rift.html` | 2 and 3 | One price rift, then "Where it trades": every exchange quoting that currency, with net after costs |
| `mockups/venue.html` | 4 and 5 | One exchange's market: its gap, costs, the route over Solana, how the call will be scored, and Route / Watch / Alert |
| `mockups/assets/` | | Map, seismogram and chart pictures the mockups use |
| `mockups/fonts/` | | Archivo variable font with the width axis (SIL Open Font License), so the mockups open offline |
| `screens/*-1440.png` | | Desktop screenshots. Match these. |
| `screens/*-390.png` | | Phone screenshots. Match these too. |
| `generator/build.js` | | Draws the map (Equal Earth projection, fault symbols along borders) and the seismograms. Port its map logic into the app's map generator. |
| `generator/build-journey.js` | | Draws the sample price chart and the 24-hour gap charts |
| `generator/anchors.json` | | Label positions (percent of map width and height) for the nine sample countries |

Open the HTML files in any browser; links between the pages work. The market pages show their default state here. The design canvas version has working tabs.

## Rules the mockups follow

- Paper ground #EEF2F3, sheet #F8FAFA, ink #1B2A4A, secondary ink #33425C and #4A5870, rules #C6D1D5, inner dividers #DCE4E7, graph grid #E1E8EB, nav background #E0E7EA.
- Price above global: red #C8341F with thrust-fault sawteeth along the country border. Price below global: blue #1F6FA8 with normal-fault ball-and-bar ticks. Seismograph: teal #00745C.
- Archivo variable. Brand at font-stretch 125%, weight 800. Section titles 21px, weight 750, stretch 112%. Body 15px with 1.45 line height. Tabular numerals for every number.
- Buttons at least 44px tall. Primary buttons are ink with #F8FAFA text.
- No all-caps labels, no monospace labels, no arrow characters in links or buttons, no middle-dot meta strings.
- One motion only: the seismograph trace draws in once on load, and not at all with reduced motion.
- Home cards never trade. Trading, watching and alerts live on market pages, after the user has evaluated the market.

## All numbers in the mockups are sample data

Goblin Chair, Moon Tax, the M values, the country premiums, the exchanges (Tango Exchange, Pampa Trade, Plata Spot, Austral X are made up) and the fee lines are illustrative. The real app computes every one of them.

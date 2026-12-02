# Star Atlas

The night sky above any city at any time, computed in the browser.

![Star Atlas: the sky over a city at night with constellation figures, the time slider and the details of a selected star](docs/screenshot-dark.png)

- An interactive sky dome (stereographic, zenith at the centre) with the bright stars sized by magnitude and coloured
  by spectral type, constellation figures and names, the Milky Way, the horizon and compass points. Star and
  constellation names are placed so that they never overlap or run off the dome.
- A time slider over the whole night, a date picker, "Now", and a play button that sweeps through the night at
  2 hours, 30 minutes or 8 minutes of sky time per second
- Tap or click a star for its name, Bayer designation, magnitude, spectral type, distance, where it is now and when it
  rises, culminates and sets; tap empty sky to pick the constellation there (IAU boundaries)
- 107 bundled cities with their time zones, or any latitude/longitude with a time zone of your choice. The app never
  asks for your location
- Map facing north, east, south or west; a sky brightness from city (brightest stars only) to remote (the
  faintest too); light and dark themes that follow the system until you pick one
- Keyboard: <kbd>/</kbd> searches cities; search any star or constellation, or choose from the brightest stars
  currently up. Screen readers hear a description of the map and each new selection
- Settings, the place and the theme stay in this browser's `localStorage`; nothing is sent anywhere

## Astronomy

`src/lib/astro.ts` follows Meeus, *Astronomical Algorithms* (2nd ed.): Greenwich mean sidereal time (12.4), rigorous
precession from J2000.0 to the date (21.2–21.4), equatorial to horizontal coordinates (13.5–13.6), and rising and
setting from the hour angle at the standard altitude −0.5667°. The unit tests check the book's worked examples:
sidereal time on 1987 April 10 (examples 12.a, 12.b), the altitude and azimuth of Venus from Washington (13.b) and
the precession of θ Persei to 2028 (21.b). Nutation, aberration and proper motion are ignored: they move a star by
well under a minute of arc over a lifetime, invisible at this scale.

A night is the 24 hours from local noon (`src/lib/night.ts`; it ends at 11:00 or 13:00 when the clocks change), so
the slider never changes date at midnight; the first view is 22:00, or later on light summer nights. Time zones are handled with `Intl` only
(`src/lib/time.ts`), including the 23- and 25-hour days around daylight-saving changes.

## Code

- `src/lib/`: astronomy, catalogue, projection, spherical geometry, time zones, nights, places and label placement.
  No DOM, all unit-tested.
- `src/ui/`: the canvas sky view (`sky.ts`), the side panel (`details.ts`), the search combobox, the coordinates
  form and the theme.
- `src/main.ts`: state and wiring.

## Run

    npm ci
    npm run dev         # development server
    npm test            # unit tests (Vitest)
    npm run typecheck   # TypeScript, no emit
    npm run lint        # oxlint
    npm run build       # type-check and build to dist/

Node 22 or later. `npm run data` rebuilds `src/data/` from the original catalogues (downloaded into `.cache/`; the
star catalogue's mirror has no working HTTPS, so its download is checked against a pinned SHA-256).

`icon.svg` at the root is the listing icon; `public/favicon.svg` is the same picture served as the page's favicon.

## Data

- **Stars**: Yale Bright Star Catalogue, 5th Revised Ed. (Hoffleit & Warren 1991; NASA ADC / CDS catalogue V/50),
  via the Harvard TDC mirror. Public domain. 2,887 stars to visual magnitude 5.5 (the map shows to magnitude 5 by
  default). Distances come from the catalogue's trigonometric parallaxes and are shown only when the parallax is at
  least 0.010″.
- **Star names**: the IAU Working Group on Star Names' approved names for 103 bright stars.
- **Constellation figures, label positions, IAU boundaries and Milky Way outline**: d3-celestial,
  https://github.com/ofrohn/d3-celestial. Its sources: the IAU constellation charts (lines), Davenhall & Leggett 1989,
  VizieR VI/49 (boundaries), and J. R. Vieira's Milky Way Outline Catalog.
- **Cities**: coordinates rounded to 0.01°, compiled for this app; time zones from the IANA Time Zone Database.

## Licences

MIT © 2026 iSquare Lab (the app's code). Shipped with it, under their own licences:

- d3-celestial data: Copyright (c) 2015, Olaf Frohn, BSD-3-Clause
- Space Grotesk font: Copyright 2020 The Space Grotesk Project Authors, SIL Open Font License 1.1
- Yale Bright Star Catalogue and IANA time zone names: public domain

The full licence texts are in `public/licenses.txt`, served with the app and linked from its footer.

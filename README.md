# Star Atlas

The night sky above any city at any time, computed in the browser.

- An interactive sky dome (stereographic, zenith at the centre) with the bright stars sized by magnitude and coloured
  by spectral type, constellation figures and names, the Milky Way, the horizon and compass points
- A time slider over the whole night, a date picker, "Now", and a play button that sweeps through the night
- Tap or click a star for its name, Bayer designation, magnitude, spectral type, distance, where it is now and when it
  rises, culminates and sets; tap empty sky to pick the constellation there (IAU boundaries)
- 108 bundled cities with their time zones, or any latitude/longitude with a time zone of your choice. The app never
  asks for your location
- Map facing north, east, south or west; a magnitude limit from city sky to very dark sky; light and dark themes
- Keyboard: search any star or constellation, or choose from the brightest stars currently up

## Astronomy

`src/lib/astro.ts` follows Meeus, *Astronomical Algorithms* (2nd ed.): Greenwich mean sidereal time (12.4), rigorous
precession from J2000.0 to the date (21.2–21.4), equatorial to horizontal coordinates (13.5–13.6), and rising and
setting from the hour angle at the standard altitude −0.5667°. The unit tests check the book's worked examples:
sidereal time on 1987 April 10 (examples 12.a, 12.b), the altitude and azimuth of Venus from Washington (13.b) and
the precession of θ Persei to 2028 (21.b). Nutation, aberration and proper motion are ignored: they move a star by
well under a minute of arc over a lifetime, invisible at this scale.

## Run

    npm ci
    npm run dev       # development server
    npm test          # unit tests (Vitest)
    npm run build     # type-check and build to dist/

Node 22 or later. `npm run data` rebuilds `src/data/` from the original catalogues (downloaded into `.cache/`).

## Data and licences

- **Stars**: Yale Bright Star Catalogue, 5th Revised Ed. (Hoffleit & Warren 1991; NASA ADC / CDS catalogue V/50),
  via the Harvard TDC mirror. Public domain. 2,887 stars to visual magnitude 5.5 (the map shows to magnitude 5 by
  default). Distances come from the catalogue's trigonometric parallaxes and are shown only when the parallax is at
  least 0.010″.
- **Star names**: the IAU Working Group on Star Names' approved names for 103 bright stars.
- **Constellation figures, label positions, IAU boundaries and Milky Way outline**: d3-celestial,
  https://github.com/ofrohn/d3-celestial, Copyright (c) 2015, Olaf Frohn, BSD-3-Clause (reproduced below and in
  `public/licenses.txt`, served with the app).
- **Cities**: coordinates and IANA time zones, compiled for this app.
- **Font**: Space Grotesk, SIL Open Font License 1.1, via `@fontsource-variable/space-grotesk`.

### d3-celestial licence

    Copyright (c) 2015, Olaf Frohn
    All rights reserved.

    Redistribution and use in source and binary forms, with or without modification, are permitted provided that
    the following conditions are met:

    1. Redistributions of source code must retain the above copyright notice, this list of conditions and the
       following disclaimer.
    2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the
       following disclaimer in the documentation and/or other materials provided with the distribution.
    3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote
       products derived from this software without specific prior written permission.

    THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED
    WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
    PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY
    DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
    PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
    CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR
    OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## Licence

MIT © 2026 iSquare Lab (the app's code). Bundled data keep their own licences, above.

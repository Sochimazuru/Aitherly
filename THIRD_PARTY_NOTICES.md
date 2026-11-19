# Third-party notices

## Founder-AI (MIT)

Aitherly's Founder Intelligence module contains TypeScript ports and adaptations of
calculator code from the Founder-AI repository:

| Aitherly file | Source file | Kind |
|---|---|---|
| `modules/founder-intelligence/src/calculators/unit-economics.ts` | `skills/founder-cfo/unit_economics.py` (`analyse`, `sensitivity`) | Port; golden values reproduced exactly |
| `modules/founder-intelligence/src/calculators/van-westendorp.ts` | `skills/founder-pricing/van_westendorp.py` (`curves`, `cross`, `analyse`) | Port |
| `modules/founder-intelligence/src/calculators/panel.ts` | `skills/founder-consumer/panel.py` (`_quota`, `deal`, tally) | Adaptation; the PRNG differs, tested by properties |
| `modules/founder-intelligence/src/calculators/verdict.ts` | `skills/founder-plan/compile.py` (`verdict`) | Adaptation |
| `modules/founder-intelligence/test/fixtures/*.example.json` | `skills/founder-cfo/example.json`, `skills/founder-consumer/customer.example.json` | Test fixtures, unchanged |

The upstream README markets its skills as trained on named public figures. Aitherly does
not reuse that copy and never presents analysis as the views of a real person (ADR-011).

```
MIT License

Copyright (c) 2026 Jake Schincariol

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fonts

Geist and Geist Mono (Vercel), SIL Open Font License 1.1, via the `geist` npm package.

## Icons

Phosphor Icons (MIT) in the application UI. The icon set used inside generated screens
(`packages/infra/src/render/icons.ts`) was drawn for Aitherly.

## Local PostgreSQL binaries

`@embedded-postgres/linux-x64` (MIT packaging) distributes the PostgreSQL server binaries,
PostgreSQL License.

## Aitherly Blueprint analysis engines

- **rea-video** by JuneYaooo, Apache License 2.0. Licence and NOTICE vendored unmodified in `vendor/rea-video/`.
- **rea-toon** by JuneYaooo, PolyForm Noncommercial 1.0.0, used commercially under written permission (`vendor/CONSENT-rea-toon.md`).
- **FFmpeg**, LGPL/GPL as configured by the Debian package used in `worker/Dockerfile`.

This product is not endorsed by the upstream authors.

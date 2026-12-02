# Design System — Deep Marine Optical Laboratory

## Replacement Visual World

PrismUV replaces the flat monochromatic light-slate V1 aesthetic with a **Deep Marine Optical Laboratory**: a world rooted in submarine photonics, spectral refraction, and precision optical telemetry.

- **Hero & Persuade (`/`)**: Deep Abyssal Optical Chamber (`#040A14` -> `#071524`) illuminated by controlled emerald and electric-azure optical caustics (zero purple/indigo gradients), showcasing a live 60fps refracting optical prism canvas above the fold, alternating below the fold with warm optical porcelain (`#F4F7F6`) and deep petrol marine (`#071A21`) bands.
- **Operate Shell (`/app`, `/app/sites/*`, `/app/settings`)**:
  - **Daylight Lab (Default)**: Committed chromatic **Deep Petrol Marine navigation rail (`#071A21`)** with luminous emerald active illumination (`#10B981`), paired with subtly tinted optical mist workspace (`#EFF4F3`) and crisp elevated porcelain surfaces (`#FFFFFF`) carrying true multi-layered offset shadows.
  - **Darkroom Observatory (Toggleable)**: Void Abyssal rail (`#050B12`), deep carbon-marine ground (`#09111B`), elevated optical glass-slate panels (`#0F1A27`), and luminous spectral accents.
- **Read Portal (`/docs`)**: Deep Petrol Marine sticky section rail flanking a calm high-contrast reading column (`68ch` max measure) with syntax-clear code slabs.

## Color & Optical Spectrum Tokens

- **Chrome & Surfaces**:
  - Rail Chrome: `--rail-bg: #071A21`, `--rail-border: #11313D`, `--rail-ink: #E8F3F1`, `--rail-muted: #8DB2BA`
  - Daylight Ground / Surface / Inset: `--bg-canvas: #EFF4F3`, `--bg-surface: #FFFFFF`, `--bg-inset: #E5ECEA`
  - Darkroom Ground / Surface / Inset: `--bg-canvas: #09111B`, `--bg-surface: #0F1A27`, `--bg-inset: #152334`
- **4-Band Optical Data Spectrum** (reserved strictly for telemetry verdicts & dispersion beams):
  - Human Verified: `--spec-human: #059669` (Dark / Luminous `#10B981`)
  - AI & Search Crawlers: `--spec-crawler: #0284C7` (Dark / Luminous `#38BDF8`)
  - Suspect Traffic: `--spec-suspect: #D97706` (Dark / Luminous `#F59E0B`)
  - Confirmed Bot / IVT: `--spec-bot: #E11D48` (Dark / Luminous `#FB7185`)

## Typography & Browser Surfaces

- **Faces**: `Space Grotesk` (`--font-display`) for headlines and tabular telemetry numerals; `Inter` (`--font-sans`) for crisp UI & prose; native system monospace strictly inside code blocks, URLs, and release hashes.
- **Tabular Numerals**: `.tabular { font-variant-numeric: tabular-nums; }` on every counter, chart tick, latency, and rate.
- **Browser Chrome**: Palette-themed `::selection`, slender custom scrollbars (`8px`), crisp focus-visible outline (`2px solid var(--spec-crawler)`), `prefers-reduced-motion` safety.

## Craft Floor Non-Negotiables

- Zero eyebrow kickers above `<h1>`/`<h2>`.
- Zero gradient text fills and zero purple/indigo glow templates.
- Zero decorative `01 / 02` heading prefixes or synthetic blinking labels.
- No nested card-in-card cages — divide multi-metric strips cleanly with hairlines and whitespace.
- One clear signature animation per stage (60fps HTML5 Optical Prism Beam Canvas on landing; animated Geo World Pulse Map & live heartbeat equalizer inside Live Pulse).

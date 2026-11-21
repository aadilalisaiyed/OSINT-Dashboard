# Landing artwork

`frontend/public/assets/atlas-intelligence-background.png` is the background image supplied by the user for AtlasOSINT on 21 November 2026. The original PNG is included unchanged, at 1672 × 941 pixels. It is served locally and is not fetched from an external image host.

`frontend/src/landing-background.css` positions the artwork behind the landing-page hero, fades its lower edge into the site, and adjusts its crop on smaller screens. `frontend/src/components/HeroOverlay.tsx` adds the glass intelligence card, reticles, and a restrained scan highlight. The previous generated SVG globe has been removed so the supplied image is the only globe in the hero.

The repository is [aadilalisaiyed/OSINT-Dashboard](https://github.com/aadilalisaiyed/OSINT-Dashboard).

// Decorative interface details sit above the supplied artwork, without a second globe.
export function HeroOverlay() {
  return (
    <div className="hero-hud">
      <div className="hud-scan" aria-hidden="true" />
      <div className="hud-reticle hud-reticle-top" aria-hidden="true" />
      <div className="hud-reticle hud-reticle-bottom" aria-hidden="true" />
      <div className="floating-intel">
        <div className="eyebrow">
          <span className="live-dot" />
          ILLUSTRATIVE INTELLIGENCE
        </div>
        <strong>example.com</strong>
        <div className="intel-foot">
          <span>Domain</span>
          <span>Public-source research</span>
        </div>
      </div>
      <div className="globe-caption">
        <span>PASSIVE COLLECTION</span>
        <span>EVIDENCE-LED ANALYSIS</span>
      </div>
    </div>
  );
}

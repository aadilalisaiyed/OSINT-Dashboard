import { useState } from 'react';
import { Link } from 'react-router';
import {
  Globe2,
  Fingerprint,
  Layers3,
  Network,
  History,
  Search,
  Radio,
  ScanLine,
  ShieldCheck,
  Plus,
  Menu,
  X,
  Link2,
  Database,
  FileSearch,
} from 'lucide-react';
import { Logo } from '../components/UI';
import { HeroOverlay } from '../components/HeroOverlay';
const features = [
  {
    icon: Fingerprint,
    title: 'Multi-target investigation',
    text: 'Start with a domain, email, or username. Follow the evidence.',
  },
  {
    icon: Radio,
    title: 'Public intelligence collection',
    text: 'Collect from permitted DNS and certificate transparency sources.',
  },
  {
    icon: Network,
    title: 'Relationship analysis',
    text: 'Connect discovered entities through recorded source evidence.',
  },
  {
    icon: History,
    title: 'Investigation history',
    text: 'Revisit findings, compare scans, and preserve the full context.',
  },
];
export function Landing() {
  const [menu, setMenu] = useState(false);
  return (
    <div className="landing">
      <div className="landing-backdrop" aria-hidden="true" />
      <nav className="landing-nav">
        <Logo />
        <div className={'nav-links ' + (menu ? 'open' : '')}>
          <a href="#home" onClick={() => setMenu(false)}>
            Home
          </a>
          <a href="#features" onClick={() => setMenu(false)}>
            Features
          </a>
          <a href="#workflow" onClick={() => setMenu(false)}>
            How it works
          </a>
          <Link to="/dashboard">Dashboard</Link>
        </div>
        <Link to="/dashboard" className="button small nav-launch">
          Launch dashboard
        </Link>
        <button
          className="icon-button mobile-menu"
          aria-label="Toggle navigation"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </nav>
      <main>
        <section className="hero container" id="home">
          <div className="hero-copy">
            <div className="hero-kicker">
              <Globe2 size={15} /> Open Source Intelligence Platform
            </div>
            <h1>
              Investigate.
              <br />
              Analyze.
              <br />
              <span>Uncover.</span>
            </h1>
            <p>
              An open-source intelligence workspace to collect, correlate, and visualize
              publicly available information across domains, usernames, and digital footprints.
            </p>
            <div className="hero-actions">
              <Link to="/investigations/new" className="button">
                Start investigation <Plus size={17} />
              </Link>
              <a href="#platform" className="button secondary">
                Explore platform
              </a>
            </div>
            <div className="hero-note">
              <ShieldCheck size={14} /> Public sources. Traceable evidence. Clear context.
            </div>
          </div>
          <HeroOverlay />
        </section>
        <section className="capabilities container" aria-label="Platform capabilities">
          <div>
            <Layers3 />
            <strong>
              3 <span>Target types</span>
            </strong>
            <p>Domain · Email · Username</p>
          </div>
          <div>
            <Radio />
            <strong>
              Public <span>Intelligence sources</span>
            </strong>
            <p>DNS · Certificate transparency</p>
          </div>
          <div>
            <Network />
            <strong>
              Connected <span>Relationship graph</span>
            </strong>
            <p>Evidence-backed connections</p>
          </div>
          <div>
            <History />
            <strong>
              Persistent <span>Investigation history</span>
            </strong>
            <p>Your research, in context</p>
          </div>
        </section>
        <section id="workflow" className="section container">
          <div className="section-heading">
            <div>
              <div className="eyebrow accent-line">THE INVESTIGATION WORKFLOW</div>
              <h2>
                From a target to
                <br className="mobile-break" /> actionable intelligence.
              </h2>
            </div>
            <p>
              A focused workflow to collect public information,
              <br />
              understand connections, and keep the evidence.
            </p>
          </div>
          <div className="workflow-grid">
            {[
              {
                icon: Search,
                title: 'Enter target',
                text: 'Define your authorized research scope.',
              },
              {
                icon: Layers3,
                title: 'Collect intelligence',
                text: 'Query available public data sources.',
              },
              {
                icon: Network,
                title: 'Analyze relationships',
                text: 'Normalize, correlate, and classify.',
              },
              {
                icon: ScanLine,
                title: 'Visualize findings',
                text: 'Explore the graph, timeline, and evidence.',
              },
            ].map(({ icon: Icon, title, text }, i) => (
              <div className="workflow-card" key={title}>
                <span className="step-index">0{i + 1}</span>
                <Icon size={28} />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="platform" className="section container">
          <div className="section-heading">
            <div>
              <div className="eyebrow accent-line">YOUR INTELLIGENCE WORKSPACE</div>
              <h2>
                See the connections.
                <br />
                Keep the context.
              </h2>
            </div>
            <Link to="/dashboard" className="text-link">
              Open your workspace <Plus size={16} />
            </Link>
          </div>
          <ProductPreview />
        </section>
        <section id="features" className="section container">
          <div className="section-heading">
            <div>
              <div className="eyebrow accent-line">BUILT FOR FOCUSED RESEARCH</div>
              <h2>Evidence at every step.</h2>
            </div>
            <p>
              Useful intelligence starts with knowing
              <br />
              where information came from.
            </p>
          </div>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, text }) => (
              <article className="feature-card" key={title}>
                <Icon size={27} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="final-cta container">
          <div className="eyebrow">START WITH A QUESTION. FOLLOW THE EVIDENCE.</div>
          <h2>
            Turn public information
            <br />
            into structured intelligence.
          </h2>
          <p>Explore information through evidence, relationships, and timelines.</p>
          <Link to="/investigations/new" className="button">
            Launch AtlasOSINT <Plus size={17} />
          </Link>
          <div className="cta-cross left">+</div>
          <div className="cta-cross right">+</div>
        </section>
      </main>
      <footer className="container">
        <div>
          <Logo />
          <p>A clearer view of public intelligence.</p>
        </div>
        <div>
          <Link to="/dashboard">Dashboard</Link>
          <a
            href="https://github.com/aadilalisaiyed/OSINT-Dashboard"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <span>For authorized, permitted-source research.</span>
          <span>© {new Date().getFullYear()} AtlasOSINT</span>
        </div>
      </footer>
    </div>
  );
}
function ProductPreview() {
  return (
    <div className="product-preview">
      <div className="preview-top">
        <span>
          <span className="live-dot" /> WORKSPACE PREVIEW
        </span>
        <span>Illustrative data · not a live investigation</span>
      </div>
      <div className="preview-content">
        <div className="preview-sidebar">
          <Logo />
          <div className="preview-active">
            <Globe2 size={16} /> Overview
          </div>
          <div>
            <Plus size={16} /> New investigation
          </div>
          <div>
            <FileSearch size={16} /> Investigations
          </div>
          <span className="preview-local">LOCAL WORKSPACE</span>
        </div>
        <div className="preview-main">
          <div className="preview-title">
            <div>
              <h3>example.com</h3>
              <p>Domain investigation · Illustration</p>
            </div>
            <span className="status status-completed">Illustrative</span>
          </div>
          <div className="preview-tabs">
            Overview <span>Graph</span> Timeline Findings Evidence
          </div>
          <div className="preview-columns">
            <div className="preview-network">
              <svg viewBox="0 0 500 250">
                <defs>
                  <radialGradient id="nodeGlow">
                    <stop stopColor="#ff233e" stopOpacity=".24" />
                    <stop offset="1" stopColor="#ff233e" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <circle cx="250" cy="125" r="90" fill="url(#nodeGlow)" />
                {[
                  [90, 40, 'www.example.com'],
                  [406, 45, 'api.example.com'],
                  [75, 126, 'mail.example.com'],
                  [407, 132, 'docs.example.com'],
                  [130, 220, '192.0.2.1'],
                  [389, 220, 'CT reference'],
                ].map(([x, y, label]) => (
                  <g key={label}>
                    <line x1="250" y1="125" x2={x} y2={y} stroke="#8c2637" />
                    <rect
                      x={Number(x) - 65}
                      y={Number(y) - 17}
                      width="130"
                      height="34"
                      rx="3"
                      fill="#111115"
                      stroke="#383139"
                    />
                    <circle cx={Number(x) - 50} cy={y} r="3" fill="#ff233e" />
                    <text
                      x={Number(x) + 5}
                      y={Number(y) + 4}
                      textAnchor="middle"
                      fill="#c4c4ce"
                      fontSize="11"
                    >
                      {label}
                    </text>
                  </g>
                ))}
                <circle cx="250" cy="125" r="40" fill="#220b13" stroke="#ff233e" />
                <text x="250" y="128" textAnchor="middle" fill="white" fontSize="12">
                  example.com
                </text>
              </svg>
              <span className="preview-watermark">ILLUSTRATIVE RELATIONSHIP GRAPH</span>
            </div>
            <div className="preview-evidence">
              <h4>
                <Database size={15} /> Evidence, connected.
              </h4>
              {[
                {
                  icon: Globe2,
                  title: 'Domain intelligence',
                  text: 'A clear starting point.',
                },
                {
                  icon: Link2,
                  title: 'Supported relationships',
                  text: 'A source behind every connection.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Transparent findings',
                  text: 'Context before conclusions.',
                },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title}>
                  <Icon size={17} />
                  <section>
                    <strong>{title}</strong>
                    <p>{text}</p>
                  </section>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

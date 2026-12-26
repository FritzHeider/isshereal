import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo, LogoMark } from '@/components/brand/Logo';

export const metadata: Metadata = {
  title: 'Brand assets',
  description: 'The isshereal logo, mark and colours, with SVG downloads for press and partners.',
  alternates: { canonical: '/brand' },
};

const COLORS = [
  { name: 'Blue', hex: '#2457d6', use: 'Brand, links, primary buttons' },
  { name: 'Ink', hex: '#0f172a', use: 'Text, dark buttons' },
  { name: 'Real green', hex: '#0e7a53', use: 'Real share, good signals' },
  { name: 'Fake red', hex: '#b91c1c', use: 'Fake share, risk signals' },
  { name: 'Blue soft', hex: '#e8efff', use: 'Highlights, selected states' },
  { name: 'Slate', hex: '#475569', use: 'Secondary text' },
];

const ASSETS = [
  { file: 'isshereal-logo.svg', label: 'Logo', dark: false, node: <Logo size={44} /> },
  { file: 'isshereal-logo-on-dark.svg', label: 'Logo on dark', dark: true, node: <Logo size={44} onDark /> },
  { file: 'isshereal-mark.svg', label: 'Mark', dark: false, node: <LogoMark size={72} /> },
  { file: 'isshereal-mark-ink.svg', label: 'Mark, ink', dark: false, node: <LogoMark size={72} tone="ink" /> },
];

export default function BrandPage() {
  return (
    <div className="dh ih-page">
      <div className="dh-wrap" style={{ display: 'grid', gap: 40 }}>
        <header style={{ display: 'grid', gap: 12, maxWidth: 720 }}>
          <p className="dh-eyebrow">Brand</p>
          <h1 className="ih-h1">The isshereal mark</h1>
          <p className="ih-muted">
            A magnifier whose lens is half solid and half hollow: the real share and the fake share of an audience,
            seen at a glance. The wordmark sets “real” in the brand blue, because that is the question every check answers.
          </p>
        </header>

        <section aria-labelledby="brand-assets" style={{ display: 'grid', gap: 16 }}>
          <h2 id="brand-assets" className="ih-h2">Downloads</h2>
          <div className="ih-brand-grid">
            {ASSETS.map((a) => (
              <figure key={a.file} className="ih-asset" style={{ margin: 0 }}>
                <div className="ih-asset__stage" data-dark={a.dark || undefined}>{a.node}</div>
                <figcaption className="ih-asset__foot">
                  <span>{a.label}</span>
                  <a className="ih-textlink" href={`/brand/${a.file}`} download>SVG</a>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section aria-labelledby="brand-colors" style={{ display: 'grid', gap: 16 }}>
          <h2 id="brand-colors" className="ih-h2">Colours</h2>
          <div className="ih-brand-grid">
            {COLORS.map((c) => (
              <div key={c.hex} className="ih-swatch">
                <div className="ih-swatch__chip" style={{ background: c.hex }} />
                <div className="ih-swatch__body">
                  <strong>{c.name}</strong>
                  <code>{c.hex}</code>
                  <span className="ih-small">{c.use}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="brand-rules" style={{ display: 'grid', gap: 12, maxWidth: 720 }}>
          <h2 id="brand-rules" className="ih-h2">Using the logo</h2>
          <ul style={{ display: 'grid', gap: 8, paddingLeft: 20 }}>
            <li>Leave clear space around the mark of at least a quarter of its width.</li>
            <li>Don’t recolour the lens halves, stretch the mark or add effects.</li>
            <li>Write the name in lower case: isshereal, or isshereal.com.</li>
            <li>Type is the system sans: San Francisco, Segoe UI or Roboto, depending on the device.</li>
          </ul>
          <p className="ih-small">
            Questions about using the brand? <Link className="ih-textlink" href="/contact">Get in touch</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}

import { Link } from 'react-router-dom';
import './AboutPage.css';

const DOMAIN_DETAILS = [
  {
    code: 'WING 01',
    title: 'Web & API Exploitation',
    focus: 'OWASP Top 10, authentication bypasses, SSRF, XSS, SQL injection, and API fuzzing.',
    tools: ['Burp Suite', 'ffuf', 'Postman', 'OWASP ZAP'],
  },
  {
    code: 'WING 02',
    title: 'Cryptography & Steganography',
    focus: 'Classical ciphers, RSA/AES attack vectors, hash collisions, and hidden media analysis.',
    tools: ['Python / PyCryptodome', 'CyberChef', 'SageMath', 'zsteg'],
  },
  {
    code: 'WING 03',
    title: 'Reverse Engineering & Pwn',
    focus: 'Disassembly, ELF/PE inspection, GDB debugging, buffer overflows, and ROP chains.',
    tools: ['Ghidra', 'GDB / pwndbg', 'Pwntools', 'Radare2'],
  },
  {
    code: 'WING 04',
    title: 'Digital Forensics & OSINT',
    focus: 'PCAP traffic reconstruction, memory dumps, disk artifacts, and open-source intelligence.',
    tools: ['Wireshark', 'Volatility', 'ExifTool', 'Autopsy'],
  },
  {
    code: 'WING 05',
    title: 'Blue Team & Network Defense',
    focus: 'Linux hardening, firewall rules, SIEM log triage, and live incident response.',
    tools: ['Nmap', 'Wazuh', 'Sysinternals', 'Zeek'],
  },
  {
    code: 'WING 06',
    title: 'Cloud & AI/LLM Security',
    focus: 'Container isolation, IAM least-privilege audits, and adversarial prompt injection testing.',
    tools: ['Docker', 'Trivy', 'ScoutSuite', 'OWASP LLM Top 10'],
  },
];

const ETHICS_RULES = [
  'Practice offensive techniques strictly inside authorized CTF platforms, local VMs, and club-hosted lab environments.',
  'Never scan, probe, or test UCEOU campus networks, student portals, or third-party systems without explicit written authorization.',
  'Report discovered vulnerabilities responsibly through proper disclosure channels.',
  'Mentor peers constructively — share writeups, build inclusive study spaces, and uphold academic integrity.',
];

export default function AboutPage() {
  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            ABOUT CIPHER CLUB · UCEOU
          </div>
          <h1 className="page-title">
            BUILT FOR CURIOUS MINDS AT{' '}
            <span className="page-title__accent">UCEOU.</span>
          </h1>
          <p className="page-lead">
            Operating under the University College of Engineering, Osmania University (UCEOU),
            Cipher Club bridges classroom computer science with practical offensive and defensive
            cybersecurity engineering.
          </p>
        </div>
      </section>

      <section className="section section--white section--bordered">
        <div className="container about-split">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              IDENTITY &amp; MISSION
            </div>
            <h2 className="section-title">Why Cipher Club Exists</h2>
            <p className="about-copy">
              Modern software runs everywhere — and securing it requires hands-on curiosity beyond
              textbooks. Cipher Club brings together UCEOU undergraduates across CSE, AI&amp;ML, ECE,
              and allied branches to dissect how systems break and how to engineer them stronger.
            </p>
            <p className="about-copy">
              Inspired by top collegiate CTF collectives, we run structured fresher orientations,
              weekend lab sprints, internal Capture The Flag leagues, and campus cyber-awareness
              drives.
            </p>
            <div className="about-actions">
              <Link to="/join" className="btn btn--primary">
                Become a Member
              </Link>
              <Link to="/events" className="btn btn--ghost">
                See Upcoming Workshops
              </Link>
            </div>
          </div>

          <div className="card about-brand-card">
            <img
              src="/media/cipher-logo.jpg"
              alt="Cipher Club Official Crest and Wordmark"
              className="about-brand-card__img"
              loading="lazy"
              decoding="async"
            />
            <div className="about-brand-card__tagline">OWN THE CODE.</div>
            <div className="about-brand-card__fullform">
              Centre for Information Protection, Hacking &amp; Ethical Research
            </div>
            <div className="about-brand-card__caption">
              Official Cipher Club Emblem · OUCE
            </div>
          </div>
        </div>
      </section>

      <section className="section section--bordered">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            SPECIALIZED WINGS
          </div>
          <h2 className="section-title about-tracks-heading">Six Core Technical Tracks</h2>

          <div className="about-tracks-grid">
            {DOMAIN_DETAILS.map((domain) => (
              <article key={domain.code} className="card card--accent-top">
                <span className="card__mono-tag">{domain.code}</span>
                <h3 className="card__title">{domain.title}</h3>
                <p className="card__text">{domain.focus}</p>
                <div className="about-tools">
                  {domain.tools.map((tool) => (
                    <span key={tool} className="tag-pill">
                      {tool}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--white">
        <div className="container">
          <div className="card ethics-card">
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              ETHICAL HACKING CHARTER
            </div>
            <h2 className="section-title">Responsible Security Pledge</h2>
            <ol className="ethics-list">
              {ETHICS_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </main>
  );
}

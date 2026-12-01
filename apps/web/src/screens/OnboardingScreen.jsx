import React, { useState, useEffect, useRef } from 'react';
import { BRAND } from '../brand.js';
import './OnboardingScreen.css';

const MARQUEE_ITEMS = [
  'Cameras',
  'Tents',
  'Drills',
  'Consoles',
  'Headphones',
  'Ladders',
  'Lenses',
  'Stoves',
];

const isCornerFinder = (idx) => {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  return (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
};

// Serpentine path through all non-finder cells in the 9x9 QR grid
const QR_SNAKE_PATH = (() => {
  const path = [];
  for (let r = 0; r < 9; r += 1) {
    for (let step = 0; step < 9; step += 1) {
      const c = r % 2 === 0 ? step : 8 - step;
      const idx = r * 9 + c;
      if (!isCornerFinder(idx)) path.push(idx);
    }
  }
  return path;
})();

const SNAKE_LENGTH = 10;

const FAQS = [
  {
    q: 'How does the security deposit work?',
    a: "Your deposit is held safely until you meet the lender and confirm the item's condition. It's refunded to your wallet as soon as the return QR is scanned.",
  },
  {
    q: 'How do pickup and return QR codes protect me?',
    a: 'The QR is generated live for each handover, so both sides confirm the exchange in person and condition photos are stored securely.',
  },
  {
    q: 'What is Demo Money?',
    a: 'Demo Money is practice credit in a demo wallet, so you can try booking and handovers without spending real funds.',
  },
  {
    q: 'Can I earn rent by lending idle equipment?',
    a: "Yes. List gear you aren't using, approve requests and get paid when the return is confirmed.",
  },
  {
    q: 'What happens if an item is returned damaged or late?',
    a: 'Photo-backed condition checks support fair resolution, and the held deposit protects owners against damage.',
  },
];

export function OnboardingScreen({ onNavigate }) {
  const [location, setLocation] = useState('Indiranagar, Bengaluru');
  const [query, setQuery] = useState('');
  const [date, setDate] = useState('');
  const [snakeHead, setSnakeHead] = useState(0);
  const [stepProgress, setStepProgress] = useState(0);
  const [openFaq, setOpenFaq] = useState(null);
  const rootRef = useRef(null);
  const stepsRef = useRef(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setStepProgress(1);
      return undefined;
    }

    const timer = setInterval(() => {
      setSnakeHead((prev) => (prev + 1) % QR_SNAKE_PATH.length);
    }, 95);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const reveals = root.querySelectorAll('.bl-reveal');
    if (typeof IntersectionObserver === 'undefined') {
      reveals.forEach((el) => el.classList.add('is-visible'));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
      );
      reveals.forEach((el) => observer.observe(el));
      return () => observer.disconnect();
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setStepProgress(1);
      return undefined;
    }

    let rafId = null;
    const updateProgress = () => {
      rafId = null;
      const el = stepsRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.82;
      const end = vh * 0.36;
      const raw = (start - rect.top) / (start - end);
      const clamped = Math.max(0, Math.min(1, raw));
      setStepProgress(clamped);
    };

    const onScroll = () => {
      if (rafId == null) rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId != null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    onNavigate('items');
  };

  return (
    <div className="bl-landing" ref={rootRef}>
      <div className="wrap">
        <header className="hero">
          <div>
            <h1>
              Borrow anything<span>in your community.</span>
            </h1>
            <p>
              Cameras, camping gear and power tools from verified neighbours. Held deposits and QR
              handovers keep everyone covered.
            </p>
            <form className="find" onSubmit={handleSearch}>
              <label>
                Where
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  aria-label="Location"
                />
              </label>
              <label>
                What
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Sony A7, tent, drill"
                  aria-label="Item"
                />
              </label>
              <label>
                When
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="Date"
                />
              </label>
              <button type="submit" className="btn">
                Search
              </button>
            </form>
          </div>
          <div className="collage">
            <div className="stamp">
              <div>
                <b>1,200+</b>local members
              </div>
            </div>
            <div className="chip">Zero deposit risk</div>
            <figure className="c1">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/v1796124469/borrowloop/landing/hero-1.jpg"
                alt="Neighbours sharing gear around a table"
              />
            </figure>
            <figure className="c2">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128104/borrowloop/landing/hero-2.png"
                alt="Camera lens"
              />
            </figure>
            <figure className="c3">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128107/borrowloop/landing/hero-3.png"
                alt="Tent interior"
              />
            </figure>
          </div>
        </header>
      </div>

      <div className="strip" aria-hidden="true">
        <div>
          {[0, 1, 2, 3, 4, 5].map((dup) => (
            <React.Fragment key={dup}>
              {MARQUEE_ITEMS.map((item) => (
                <React.Fragment key={`${dup}-${item}`}>
                  <span>{item}</span>
                  <em>/</em>
                </React.Fragment>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>

      <section id="browse">
        <div className="wrap">
          <div className="head bl-reveal">
            <h2>Everything you need is two streets away.</h2>
            <p>High-value gear on demand from verified members in your area.</p>
          </div>
          <div className="bento bl-reveal">
            <button type="button" className="tile a" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128109/borrowloop/landing/bento-cameras.png"
                alt=""
              />
              <div>
                <h3>Cameras &amp; Creators</h3>
                <p>DSLRs, 4K lenses, ring lights and microphones</p>
              </div>
            </button>
            <button type="button" className="tile" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128111/borrowloop/landing/bento-camping.png"
                alt=""
              />
              <div>
                <h3>Outdoor &amp; Camping</h3>
                <p>Tents, sleeping bags, stoves</p>
              </div>
            </button>
            <button type="button" className="tile" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/v1796124469/borrowloop/landing/bento-tools.jpg"
                alt=""
              />
              <div>
                <h3>Tools &amp; DIY</h3>
                <p>Drills, socket sets, ladders</p>
              </div>
            </button>
            <button type="button" className="tile d" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128113/borrowloop/landing/bento-gaming.png"
                alt=""
              />
              <div>
                <h3>Gaming &amp; Consoles</h3>
                <p>Nintendo Switch, controllers, party games</p>
              </div>
            </button>
            <button type="button" className="tile" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128261/borrowloop/landing/bento-audio.jpg"
                alt=""
              />
              <div>
                <h3>Audio &amp; Music</h3>
                <p>Headphones &amp; guitars</p>
              </div>
            </button>
            <button type="button" className="tile" onClick={() => onNavigate('items')}>
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128115/borrowloop/landing/bento-specialty.png"
                alt=""
              />
              <div>
                <h3>Specialty Gear</h3>
                <p>Precision tools &amp; electronics</p>
              </div>
            </button>
            <button type="button" className="tile t" onClick={() => onNavigate('create-item')}>
              <div>
                <h3>Got gear idle?</h3>
                <p>Lend it and earn</p>
              </div>
            </button>
          </div>
        </div>
      </section>

      <div className="wrap">
        <div className="reserve bl-reveal">
          <div>
            <h2>Lock your gear with BorrowLoop Reserve.</h2>
            <p>
              Planning a shoot, a camping trip or a home renovation? Lock dates up to 30 days ahead
              with guaranteed availability and no charge until pickup.
            </p>
            <button type="button" className="btn" onClick={() => onNavigate('items')}>
              Reserve an item
            </button>
            <small>Free cancellation up to 6 hours before</small>
          </div>
          <div className="cal">
            <h3>
              Sony A7 IV <span>Dec</span>
            </h3>
            <div className="days">
              <b>M</b>
              <b>T</b>
              <b>W</b>
              <b>T</b>
              <b>F</b>
              <b>S</b>
              <b>S</b>
              <i className="x">1</i>
              <i className="x">2</i>
              <i>3</i>
              <i>4</i>
              <i className="on">5</i>
              <i className="on">6</i>
              <i className="on">7</i>
            </div>
            <ul className="perks">
              <li>Guaranteed availability: no double bookings</li>
              <li>Deposit held safely until you meet the lender</li>
              <li>Instant refund to your wallet when the return QR is scanned</li>
            </ul>
          </div>
        </div>
      </div>

      <section id="lend">
        <div className="wrap qr">
          <div className="phone bl-reveal">
            <div className="live">Live QR handover</div>
            <div className="qrbox">
              {Array.from({ length: 81 }, (_, idx) => {
                if (isCornerFinder(idx)) {
                  return <i key={idx} className="finder" />;
                }
                const pathPos = QR_SNAKE_PATH.indexOf(idx);
                const dist = (snakeHead - pathPos + QR_SNAKE_PATH.length) % QR_SNAKE_PATH.length;
                if (dist === 0) return <i key={idx} className="snake-head" />;
                if (dist > 0 && dist < SNAKE_LENGTH) {
                  const fade = 1 - dist / SNAKE_LENGTH;
                  return (
                    <i key={idx} className="snake-body" style={{ opacity: Math.max(0.28, fade) }} />
                  );
                }
                return <i key={idx} className="o" />;
              })}
            </div>
            <h4>Sony Alpha A7 IV</h4>
            <p>Scan at pickup to release the gear</p>
            <span className="pill">Deposit held ₹5,000 · Demo money</span>
            <p style={{ marginTop: 10 }}>Handover window 24h · Condition: Like new</p>
          </div>
          <div>
            <h2 className="bl-reveal">Meet up. Scan. Borrow with confidence.</h2>
            <p className="bl-reveal">
              No awkward deposit talks. When you meet the lender, scan the dynamic QR on their
              screen. Condition photos sync instantly and the countdown begins.
            </p>
            <div className="steps" ref={stepsRef}>
              <span
                className="steps-line-fill"
                style={{ transform: `scaleY(${stepProgress})` }}
                aria-hidden="true"
              />
              <div className={`step-item ${stepProgress >= 0.05 ? 'is-active' : ''}`}>
                <b>Meet the lender</b>
                <span>Pick a public spot in your neighbourhood.</span>
              </div>
              <div className={`step-item ${stepProgress >= 0.45 ? 'is-active' : ''}`}>
                <b>Scan the QR</b>
                <span>Both phones sync and the deposit is held.</span>
              </div>
              <div className={`step-item ${stepProgress >= 0.85 ? 'is-active' : ''}`}>
                <b>Return and scan again</b>
                <span>Your deposit is refunded straight to your wallet.</span>
              </div>
            </div>
            <button
              type="button"
              className="btn o"
              style={{ marginTop: 32 }}
              onClick={() => onNavigate('items')}
            >
              Browse nearby gear
            </button>
          </div>
        </div>
      </section>

      <div className="wrap" id="trust">
        <div className="trust bl-reveal">
          <div>
            <h2>Borrow and lend with complete peace of mind.</h2>
            <p>
              Every booking is protected by held deposits. Owners stay covered against damage,
              borrowers get fair photo-backed support, and ratings build a trusted community.
            </p>
            <button type="button" className="btn" onClick={() => onNavigate('communities')}>
              Join a community
            </button>
            <button type="button" className="btn o" onClick={() => onNavigate('signup')}>
              Sign up free
            </button>
          </div>
          <div className="big">
            <svg viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" strokeWidth="1.6">
              <path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />
            </svg>
            <b>100% deposit protected</b>
            <span>Held security deposits and in-person QR check-in</span>
          </div>
        </div>
      </div>

      <section>
        <div className="wrap">
          <div className="head bl-reveal">
            <h2>Built for the way you live and make.</h2>
            <p>Everyday sharing for creators, adventurers and makers.</p>
          </div>
          <div className="uses">
            <div className="use bl-reveal">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128117/borrowloop/landing/use-creators.png"
                alt="Creators working together"
              />
              <h3>Creators &amp; Studios</h3>
              <p>
                Save on production budgets. Borrow cinema cameras, wireless audio and studio
                lighting from verified peers.
              </p>
              <button type="button" className="use-link" onClick={() => onNavigate('items')}>
                Browse creator gear
              </button>
            </div>
            <div className="use">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/f_auto,q_auto/v1796128119/borrowloop/landing/use-expeditions.png"
                alt="Tent at sunrise"
              />
              <h3>Weekend Expeditions</h3>
              <p>
                Gear for treks, road trips and festivals: 4-person waterproof tents, power stations
                and action cameras.
              </p>
              <button type="button" className="use-link" onClick={() => onNavigate('items')}>
                Find outdoor gear
              </button>
            </div>
            <div className="use">
              <img
                src="https://res.cloudinary.com/daexb6g02/image/upload/v1796124471/borrowloop/landing/use-diy.jpg"
                alt="Minimal home interior"
              />
              <h3>Home &amp; DIY</h3>
              <p>
                Fix furniture and mount shelves without buying heavy tools you&apos;ll use once.
              </p>
              <button type="button" className="use-link" onClick={() => onNavigate('items')}>
                Find DIY tools
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="wrap" id="community">
        <div className="comm bl-reveal">
          <div>
            <h2>Bring BorrowLoop to your company, society or co-working hub.</h2>
            <p>
              Create a private sharing circle for your workplace, neighbourhood or club, with
              verified member signups and zero hassle.
            </p>
            <ul className="perks">
              <li>Easy member approval controls</li>
              <li>Private sharing for verified members</li>
              <li>No technical setup</li>
            </ul>
          </div>
          <button type="button" className="btn" onClick={() => onNavigate('create-community')}>
            Create a community
          </button>
        </div>
      </div>

      <section id="faq">
        <div className="wrap faq bl-reveal">
          <h2>Questions, answered.</h2>
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className={`faq-item ${isOpen ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                >
                  <span>{item.q}</span>
                </button>
                <div className="faq-panel">
                  <div className="faq-panel-inner">
                    <p>{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <footer>
        <div className="wrap">
          <div className="fg">
            <div>
              <a
                className="logo"
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <span
                  style={{ width: 24, height: 24, display: 'inline-block', color: '#ffffff' }}
                  dangerouslySetInnerHTML={{ __html: BRAND.logo.svg }}
                />
                {BRAND.appName}
              </a>
              <p style={{ fontSize: 14, marginTop: 14, maxWidth: 280 }}>
                Neighbours sharing everyday gear safely, with held deposits and verified handovers.
              </p>
            </div>
            <div>
              <h4>Platform</h4>
              <ul>
                <li>
                  <button type="button" onClick={() => onNavigate('items')}>
                    Borrow gear
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('create-item')}>
                    Lend &amp; earn
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('communities')}>
                    Community circles
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('wallet')}>
                    Demo wallet
                  </button>
                </li>
              </ul>
            </div>
            <div>
              <h4>Trust &amp; safety</h4>
              <ul>
                <li>
                  <a href="#lend">QR handover check-in</a>
                </li>
                <li>
                  <a href="#trust">Protected deposits</a>
                </li>
                <li>
                  <a href="#community">Community ratings</a>
                </li>
                <li>
                  <a href="#faq">24/7 care support</a>
                </li>
              </ul>
            </div>
            <div>
              <h4>Company</h4>
              <ul>
                <li>
                  <a href="#browse">About BorrowLoop</a>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('items')}>
                    Browse catalog
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('signup')}>
                    Create account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => onNavigate('login')}>
                    Sign in
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="wm" aria-hidden="true">
            BorrowLoop
          </div>
          <div className="fb">
            <span>© 2026 BorrowLoop Technologies Inc. All rights reserved.</span>
            <span>English (IN) · New Delhi, India</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Calendar,
  MapPin,
  ArrowRight,
  Shield,
  ChevronDown,
  Camera,
  Tent,
  Wrench,
  Gamepad2,
  Headphones,
  BookOpen,
  CheckCircle2,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';

export function OnboardingScreen({ onNavigate }) {
  const [pickupLocation, setPickupLocation] = useState('Indiranagar, Bengaluru');
  const [itemQuery, setItemQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [openFaq, setOpenFaq] = useState(null);
  const [showDemoStrip, setShowDemoStrip] = useState(true);
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sections = root.querySelectorAll('.reveal-section');
    if (typeof IntersectionObserver === 'undefined') {
      sections.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' },
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const toggleFaq = (index) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    onNavigate('items');
  };

  const categories = [
    {
      id: 'electronics_and_gadgets',
      title: 'Cameras & Creators',
      desc: 'DSLRs, 4K lenses, ring lights & microphones',
      image:
        'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80',
      icon: Camera,
    },
    {
      id: 'outdoor_and_camping',
      title: 'Outdoor & Camping',
      desc: 'Waterproof dome tents, sleeping bags & stoves',
      image:
        'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80',
      icon: Tent,
    },
    {
      id: 'tools_and_diy',
      title: 'Tools & DIY Hardware',
      desc: 'Cordless power drills, socket sets & ladders',
      image:
        'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80',
      icon: Wrench,
    },
    {
      id: 'board_games_and_hobbies',
      title: 'Gaming & Consoles',
      desc: 'Nintendo Switch, controllers & party games',
      image:
        'https://images.unsplash.com/photo-1578303512597-81e6cc155b3e?auto=format&fit=crop&w=600&q=80',
      icon: Gamepad2,
    },
    {
      id: 'musical_instruments',
      title: 'Audio & Music',
      desc: 'Noise-cancelling headphones & guitars',
      image:
        'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=600&q=80',
      icon: Headphones,
    },
    {
      id: 'books_and_study',
      title: 'Specialty & Professional Gear',
      desc: 'High-precision tools, electronics & specialty gear',
      image:
        'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=600&q=80',
      icon: BookOpen,
    },
  ];

  const faqs = [
    {
      q: 'How does the security deposit work?',
      a: 'When you book an item, the required deposit is safely held by BorrowLoop. Your money is never sent directly to the owner, it stays protected until you return the item and complete the handover check.',
    },
    {
      q: 'How do pickup and return QR codes protect me?',
      a: 'When you meet in person, both of you scan a quick QR code in the app. This confirms the handover, records the item’s condition, and automatically starts or ends your rental timer.',
    },
    {
      q: 'What is Demo Money?',
      a: 'BorrowLoop includes a built-in demo wallet so you can try everything safely. Every new account starts with free Demo Money to test bookings, security deposits, and payouts without using real cash.',
    },
    {
      q: 'Can I earn rent by lending my own idle equipment?',
      a: 'Yes! Simply sign up, join a local or neighborhood community, and list your item with photos, daily rent, and deposit. Once approved, members can book your gear and you earn 90% of the daily rental rate.',
    },
    {
      q: 'What happens if an item is returned damaged or late?',
      a: 'If an item is returned late, standard late fees are covered from the held deposit. If there is any damage or issue, either person can pause the deposit and request support with photos so our Care Team can help resolve it fairly.',
    },
  ];

  return (
    <div ref={rootRef} className="w-full bg-white text-slate-900 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqs.map((faq) => ({
              '@type': 'Question',
              name: faq.q,
              acceptedAnswer: {
                '@type': 'Answer',
                text: faq.a,
              },
            })),
          }),
        }}
      />
      {/* DEMO MONEY BANNER */}
      {showDemoStrip && (
        <section className="relative sm:sticky sm:top-[60px] z-30 bg-amber-500 text-black py-2 px-3 sm:px-4 font-medium text-xs border-b border-amber-600/20">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 bg-black text-amber-300 rounded font-bold text-[10px] whitespace-nowrap shrink-0">
                Demo Mode
              </span>
              <span className="truncate sm:whitespace-normal">
                Pre-loaded with Demo Money — try borrowing &amp; lending risk-free.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('items')}
                className="hidden sm:inline underline font-bold hover:text-white transition whitespace-nowrap shrink-0 ml-1"
              >
                Browse all items &rarr;
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowDemoStrip(false)}
              aria-label="Dismiss demo mode banner"
              className="w-9 h-9 -mr-1 rounded-lg flex items-center justify-center hover:bg-black/15 active:bg-black/20 transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* 1. HERO SECTION (Uber 2-column layout) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 animate-page-enter">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Headline & Booking Search Card */}
          <div className="lg:col-span-6 space-y-6">
            {/* Display Headline */}
            <div>
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-black leading-tight">
                Borrow anything in your community
              </h1>
              <p className="mt-3 text-base text-neutral-600 font-normal leading-relaxed">
                Access high-value cameras, camping gear, and power tools from verified neighbors.
                Secured with escrow deposits and QR handovers.
              </p>
            </div>

            {/* Uber Search Card */}
            <form
              onSubmit={handleSearchSubmit}
              className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-5 space-y-3"
            >
              {/* Location Input */}
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-neutral-500">
                  <MapPin className="w-4 h-4 text-neutral-700" />
                </div>
                <input
                  type="text"
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  placeholder="Pickup location or city"
                  className="w-full pl-10 pr-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white text-sm font-medium text-black rounded-xl border border-neutral-200 outline-none focus:border-black transition"
                />
              </div>

              {/* Item Query Input */}
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-neutral-500">
                  <Search className="w-4 h-4 text-neutral-700" />
                </div>
                <input
                  type="text"
                  value={itemQuery}
                  onChange={(e) => setItemQuery(e.target.value)}
                  placeholder="What item do you need? (e.g. Sony A7, Camping tent, Drill)"
                  className="w-full pl-10 pr-4 py-3 bg-neutral-50 hover:bg-neutral-100/70 focus:bg-white text-sm font-medium text-black rounded-xl border border-neutral-200 outline-none focus:border-black transition"
                />
              </div>

              {/* Date Range Inputs */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative flex items-center">
                  <div className="absolute left-3 text-neutral-500">
                    <Calendar className="w-3.5 h-3.5 text-neutral-700" />
                  </div>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full pl-9 pr-2 py-2.5 bg-neutral-50 text-xs font-medium text-neutral-800 rounded-xl border border-neutral-200 outline-none focus:border-black transition"
                  />
                </div>
                <div className="relative flex items-center">
                  <div className="absolute left-3 text-neutral-500">
                    <Calendar className="w-3.5 h-3.5 text-neutral-700" />
                  </div>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full pl-9 pr-2 py-2.5 bg-neutral-50 text-xs font-medium text-neutral-800 rounded-xl border border-neutral-200 outline-none focus:border-black transition"
                  />
                </div>
              </div>

              {/* Main Call to Action Button */}
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  className="w-full py-3.5 px-6 bg-black hover:bg-neutral-800 active:scale-[0.99] text-white font-bold text-sm rounded-xl transition flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>See available items</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Hero Visual Artwork */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-xl overflow-hidden shadow-xl aspect-[4/3] border border-neutral-200 bg-neutral-100">
              <img
                src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80"
                alt="Community members collaborating and sharing equipment"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex items-end p-6">
                <div className="text-white space-y-1">
                  <h3 className="text-xl font-bold text-white">Join 1,200+ local members</h3>
                  <p className="text-xs text-neutral-200">
                    Share cameras, tools, and sports gear with zero deposit risk.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3."EXPLORE WHAT YOU CAN BORROW" (Uber 6-Card Category Grid) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 reveal-section">
        <div className="space-y-2 mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
            Explore what you can borrow with BorrowLoop
          </h2>
          <p className="text-sm text-neutral-500">
            High-utility gear available on-demand from verified members in your area
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <div
                key={cat.id}
                onClick={() => onNavigate('items')}
                className="group cursor-pointer bg-neutral-50 hover:bg-neutral-100/80 rounded-2xl p-5 border border-neutral-200 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-base text-black group-hover:text-neutral-600 transition">
                      {cat.title}
                    </span>
                    <Icon className="w-5 h-5 text-neutral-400 group-hover:text-black transition" />
                  </div>
                  <p className="text-xs text-neutral-500 leading-relaxed">{cat.desc}</p>
                </div>

                <div className="h-36 rounded-xl overflow-hidden bg-neutral-200">
                  <img
                    src={cat.image}
                    alt={cat.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>

                <div className="pt-1 flex items-center justify-between text-xs font-bold text-black group-hover:underline">
                  <span>View items</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4."PLAN FOR LATER" (Uber Reserve Split Feature Card) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 reveal-section">
        <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-8 sm:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left side */}
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight">
                Get your gear locked with BorrowLoop Reserve
              </h2>
              <p className="text-sm text-neutral-600 leading-relaxed max-w-lg">
                Planning a shoot, camping trip, or home renovation? Lock dates up to 30 days ahead
                with guaranteed calendar availability and zero charge until pickup.
              </p>

              {/* Quick Reserve Action */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('items')}
                  className="px-6 py-3 bg-black hover:bg-neutral-800 text-white font-bold text-xs rounded-lg transition flex items-center gap-2"
                >
                  <span>Reserve an item</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs text-neutral-500 font-medium">
                  Free cancellation up to 6 hours before
                </span>
              </div>
            </div>

            {/* Right side bullets */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-neutral-200 space-y-4 shadow-xs">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-black shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-black">Guaranteed Availability</h4>
                  <p className="text-xs text-neutral-600">
                    No double-booking conflicts. Once confirmed, your dates are exclusively reserved
                    for you.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-black shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-black">Protected Security Deposit</h4>
                  <p className="text-xs text-neutral-600">
                    Your deposit stays safely held until you meet up and confirm the item&apos;s
                    condition.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-black shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-bold text-black">Instant Deposit Refund</h4>
                  <p className="text-xs text-neutral-600">
                    Your deposit is refunded straight to your wallet as soon as the return QR is
                    scanned.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. DARK CONTRAST SECTION (Matching"Uber One" Spotlight) */}
      <section className="bg-black text-white py-16 px-4 sm:px-6 lg:px-8 reveal-section">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-4">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Borrow and lend with complete peace of mind
            </h2>
            <p className="text-sm text-neutral-400 max-w-xl leading-relaxed">
              Every booking is protected by our held-deposit guarantee. Owners stay protected
              against damage, borrowers get fair photo-backed support, and everyone builds a trusted
              community rating.
            </p>
            <div className="pt-2 flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('communities')}
                className="px-6 py-3 bg-white hover:bg-neutral-100 text-black font-bold text-xs rounded-lg transition"
              >
                Join a community
              </button>
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="px-6 py-3 bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs rounded-lg transition border border-neutral-700"
              >
                Sign up free
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-center">
            <div className="p-8 rounded-xl bg-neutral-900 border border-neutral-800 text-center space-y-4 w-full max-w-sm">
              <Shield className="w-12 h-12 text-white mx-auto" />
              <div className="text-2xl font-bold text-white">100% Deposit Protected</div>
              <p className="text-xs text-neutral-400">
                Backed by held security deposits and quick in-person QR check-in.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6."BORROW WITH FRIENDS SEAMLESSLY" (Split Feature) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 reveal-section">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: Graphic Mockup */}
          <div className="lg:col-span-6 bg-neutral-50 rounded-xl p-8 border border-neutral-200">
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-bold text-xs text-neutral-900">Live QR Handover</span>
                </div>
                <span className="text-[11px] font-mono text-neutral-500">REF #BL-8921</span>
              </div>

              <div className="flex items-center gap-4">
                <div className="p-3 bg-neutral-100 rounded-xl">
                  <QrCode className="w-14 h-14 text-neutral-800" />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-neutral-900">
                    Sony Alpha A7 IV Mirrorless Camera
                  </div>
                  <div className="text-[11px] text-neutral-500">Scan pickup QR to release gear</div>
                  <span className="inline-block px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px]">
                    Deposit Held: ₹5,000.00
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
                <span>Handover window: 24h</span>
                <span className="font-bold text-black">Condition: Like New</span>
              </div>
            </div>
          </div>

          {/* Right: Text explanation */}
          <div className="lg:col-span-6 space-y-4">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight">
              Meet up, scan, and borrow with total confidence
            </h2>
            <p className="text-sm text-neutral-600 leading-relaxed">
              No awkward deposit negotiations. When you meet the lender, simply scan the dynamic QR
              code on their screen. Both parties synchronize instantly in real time, condition
              photos are stored securely, and the countdown begins.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('items')}
                className="text-xs font-bold text-black underline flex items-center gap-1 hover:text-neutral-600 transition"
              >
                <span>Browse nearby gear &rarr;</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 7. THREE-CARD EDITORIAL GRID (Matching Uber 3-card photo grid) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 reveal-section">
        <div className="space-y-2 mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
            Use BorrowLoop to power your lifestyle
          </h2>
          <p className="text-sm text-neutral-500">
            Everyday sharing tailored to creators, professionals, and makers
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1 */}
          <div className="space-y-4">
            <div className="h-56 rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200">
              <img
                src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=800&q=80"
                alt="Creator borrowing high-end cameras and audio equipment"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-lg text-black">Creators & Studios</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Save substantially on production budgets. Borrow cinema cameras, wireless audio
                mics, and studio lighting from verified peers across your neighborhood.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('items')}
                className="pt-1 text-xs font-bold text-black hover:underline flex items-center gap-1"
              >
                <span>Browse creator gear</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 2 */}
          <div className="space-y-4">
            <div className="h-56 rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200">
              <img
                src="https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80"
                alt="Weekend camping and outdoor gear"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-lg text-black">Weekend Expeditions</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Gear up for treks, road trips, and music festivals with 4-person waterproof tents,
                portable power stations, and GoPro action cameras.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('items')}
                className="pt-1 text-xs font-bold text-black hover:underline flex items-center gap-1"
              >
                <span>Find outdoor gear</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Card 3 */}
          <div className="space-y-4">
            <div className="h-56 rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200">
              <img
                src="https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=800&q=80"
                alt="Tools and DIY home improvement"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <h3 className="font-bold text-lg text-black">Home & DIY Projects</h3>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Fix furniture and mount shelves without buying heavy tools you only need once.
                Borrow cordless hammer drills and toolkits for a weekend.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('items')}
                className="pt-1 text-xs font-bold text-black hover:underline flex items-center gap-1"
              >
                <span>Find DIY tools</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 8."LOOKING FOR CAMPUS SOLUTIONS?" (Matching Uber for Business) */}
      <section className="bg-black text-white py-16 px-4 sm:px-6 lg:px-8 reveal-section">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Bring BorrowLoop to your company, society, or co-working hub
            </h2>
            <p className="text-sm text-neutral-400 max-w-xl leading-relaxed">
              Create a private sharing circle for your workplace, neighborhood, or club with
              verified member signups and zero hassle.
            </p>
            <div className="pt-2 flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('communities')}
                className="px-6 py-3 bg-white hover:bg-neutral-100 text-black font-bold text-xs rounded-lg transition"
              >
                Create a community
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900 p-6 space-y-3">
            <div className="text-sm font-bold text-white">Community Organizer Perks</div>
            <ul className="text-xs text-neutral-400 space-y-2">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-white" />
                <span>Easy member approval controls</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-white" />
                <span>Private sharing restricted to verified members</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-white" />
                <span>No technical setup required</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 9. FREQUENTLY ASKED QUESTIONS (Uber-style Accordion) */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16 space-y-6 reveal-section">
        {/* Schema.org FAQPage JSON-LD for Google Rich Results */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: faqs.map((faq) => ({
                '@type': 'Question',
                name: faq.q,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: faq.a,
                },
              })),
            }),
          }}
        />

        <div className="text-center space-y-2 mb-8">
          <h2 className="text-3xl font-extrabold text-black tracking-tight">
            Frequently asked questions
          </h2>
          <p className="text-xs text-neutral-500">
            Everything you need to know about peer borrowing and escrow
          </p>
        </div>

        <div className="divide-y divide-neutral-200 border-y border-neutral-200">
          {faqs.map((faq, index) => (
            <div key={index} className="py-4">
              <button
                type="button"
                onClick={() => toggleFaq(index)}
                className="w-full flex items-center justify-between text-left font-bold text-base text-black hover:text-neutral-600 transition"
              >
                <span>{faq.q}</span>
                <ChevronDown
                  className={`w-5 h-5 text-neutral-500 shrink-0 transition-transform duration-200 ${
                    openFaq === index ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div className={`accordion-content ${openFaq === index ? 'is-open' : ''}`}>
                <div className="accordion-inner">
                  <p className="mt-3 text-xs text-neutral-600 leading-relaxed pr-8">{faq.a}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 10."DO MORE IN THE APP" (PWA / Mobile Section) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 reveal-section">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-neutral-50 rounded-2xl p-6 border border-neutral-200 flex items-center gap-6">
            <div className="p-3 bg-white rounded-xl border border-neutral-200 shadow-xs">
              <QrCode className="w-16 h-16 text-black" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base text-black">Scan to open on mobile</h3>
              <p className="text-xs text-neutral-500">
                Point your phone camera to experience mobile QR handovers and push alerts.
              </p>
            </div>
          </div>

          <div className="bg-neutral-50 rounded-2xl p-6 border border-neutral-200 flex items-center gap-6">
            <div className="p-3 bg-black text-white rounded-xl shadow-xs">
              <Smartphone className="w-16 h-16" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base text-black">Install the BorrowLoop App</h3>
              <p className="text-xs text-neutral-500">
                Get instant booking alerts and quick camera access for QR check-ins right from your
                home screen.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 11. GLOBAL FOOTER (Uber pitch black footer) */}
      <footer className="bg-black text-white pt-16 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-12">
          {/* Top Footer: Brand */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-8">
            <div className="text-2xl font-black tracking-tight text-white">BorrowLoop</div>
            <div className="text-xs text-neutral-400">
              <a
                href="#help"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('communities');
                }}
                className="hover:text-white transition"
              >
                Visit Community Center &rarr;
              </a>
            </div>
          </div>

          {/* 4 Link Columns */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-xs text-neutral-400">
            <div className="space-y-3">
              <h4 className="font-bold text-white text-[11px]">Platform</h4>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('items')}
                    className="hover:text-white"
                  >
                    Borrow Gear
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('signup')}
                    className="hover:text-white"
                  >
                    Lend & Earn
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('communities')}
                    className="hover:text-white"
                  >
                    Community Circles
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="hover:text-white"
                  >
                    Demo Wallet
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-white text-[11px]">Trust & Safety</h4>
              <ul className="space-y-2">
                <li>
                  <span className="hover:text-white cursor-pointer">QR Handover Check-in</span>
                </li>
                <li>
                  <span className="hover:text-white cursor-pointer">Protected Deposits</span>
                </li>
                <li>
                  <span className="hover:text-white cursor-pointer">Community Ratings</span>
                </li>
                <li>
                  <span className="hover:text-white cursor-pointer">24/7 Care Support</span>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-white text-[11px]">Company</h4>
              <ul className="space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('communities')}
                    className="hover:text-white"
                  >
                    About BorrowLoop
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('items')}
                    className="hover:text-white"
                  >
                    Browse Catalog
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('signup')}
                    className="hover:text-white"
                  >
                    Create Account
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="hover:text-white"
                  >
                    Sign In
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="font-bold text-white text-[11px]">Safe Sharing</h4>
              <p className="text-[11px] leading-relaxed text-neutral-400">
                BorrowLoop connects neighbors and local communities to share everyday gear safely
                with held deposits and verified handovers.
              </p>
              <div className="pt-1">
                <span className="inline-block px-2.5 py-1 bg-amber-400/20 text-amber-300 border border-amber-400/30 rounded font-semibold text-[10px]">
                  Demo Money Enabled
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Bar: Copyright & Location */}
          <div className="border-t border-neutral-800 pt-8 flex flex-wrap items-center justify-between gap-4 text-xs text-neutral-400">
            <div>
              &copy; {new Date().getFullYear()} BorrowLoop Technologies Inc. All rights reserved.
            </div>
            <div className="flex items-center gap-6">
              <span>English (IN)</span>
              <span>New Delhi, India</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default OnboardingScreen;

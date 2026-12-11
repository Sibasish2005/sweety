import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { slots } from '../../../shared/reading.js';
import { SweetyLockup } from '@/components/SweetyLogo.jsx';
import { cn } from '@/lib/utils.js';

const DotField = lazy(() => import('@/components/DotField.jsx'));

const SLOT_DETAILS = [
  {
    id: 'morning',
    value: 94,
    window: '06:00 – 09:00',
    tag: 'Fasting baseline',
    note: 'Captures overnight hepatic glucose output before breakfast.'
  },
  {
    id: 'breakfast',
    value: 118,
    window: '09:30 – 11:30',
    tag: 'Post-prandial peak',
    note: 'Tracks morning carbohydrate response 1–2 hours after eating.'
  },
  {
    id: 'lunch',
    value: 104,
    window: '13:30 – 15:30',
    tag: 'Midday stability',
    note: 'Monitors daytime glycemic drift and medication timing.'
  },
  {
    id: 'dinner',
    value: 110,
    window: '20:00 – 22:00',
    tag: 'Evening closure',
    note: 'Completes the four-slot daily log before overnight rest.'
  }
];

const REPORT_PREVIEW = [
  { title: 'Daily report', period: '15 Oct 2026', average: 102.5, low: 101, high: 104, count: 2 },
  { title: 'Month-to-date', period: '1 – 15 Oct 2026', average: 105.0, low: 101, high: 110, count: 3 },
  { title: 'Previous month', period: '1 – 30 Sep 2026', average: 90.0, low: 90, high: 90, count: 1 }
];

const CLINICAL_FAQS = [
  {
    q: 'Why does Sweety limit entries to four specific slots per day?',
    a: 'Structured four-slot logging (Morning (fasting), After breakfast, After lunch, After dinner) keeps daily comparisons clinically consistent and prevents duplicate entries.'
  },
  {
    q: 'What glucose range and units are supported?',
    a: 'Sweety records whole numbers from 40 to 600 mg/dl, inclusive. Both the client form and the PostgreSQL API enforce these bounds.'
  },
  {
    q: 'How is patient data isolated?',
    a: 'Every session is authenticated and scoped to the signed-in patient ID. Patients can only read, edit, or delete their own readings and reports.'
  }
];

function LongArrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 12"
      fill="none"
      className="h-3 w-12 shrink-0 transition-transform duration-300 group-hover:translate-x-1.5"
    >
      <path d="M0 6H45.5" stroke="currentColor" strokeWidth="1.35" />
      <path d="M40.5 1.5L46 6L40.5 10.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LandingPage({ onNavigate, patient, reducedMotion }) {
  const rootRef = useRef(null);
  const progressRef = useRef(null);
  const heroBgRef = useRef(null);
  const tabRefs = useRef([]);
  const [activeSlotId, setActiveSlotId] = useState('morning');
  const [dotsReady, setDotsReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDotsReady(true), 50);
    return () => window.clearTimeout(timer);
  }, []);

  function handleTabKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % slots.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + slots.length) % slots.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = slots.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setActiveSlotId(slots[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return undefined;
    let cancelled = false;
    let ctx = null;

    const timer = window.setTimeout(async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'),
        import('gsap/ScrollTrigger')
      ]);
      if (cancelled || !rootRef.current) return;
      gsap.registerPlugin(ScrollTrigger);

      ctx = gsap.context(() => {
        if (progressRef.current) {
          gsap.to(progressRef.current, {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: rootRef.current,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 0.25
            }
          });
        }

        gsap.fromTo(
          '.hero-bg-image',
          { scale: 1.08, yPercent: 0 },
          {
            scale: 1.18,
            yPercent: 10,
            ease: 'none',
            scrollTrigger: {
              trigger: '.hero-stage',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.5
            }
          }
        );

        gsap.utils.toArray('.scroll-reveal').forEach(el => {
          gsap.from(el, {
            y: 28,
            opacity: 0,
            duration: 0.65,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 88%',
              once: true
            }
          });
        });

        gsap.utils.toArray('.parallax-media').forEach(img => {
          gsap.fromTo(
            img,
            { yPercent: -8, scale: 1.12 },
            {
              yPercent: 8,
              scale: 1.12,
              ease: 'none',
              scrollTrigger: {
                trigger: img.parentElement,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.5
              }
            }
          );
        });

        gsap.utils.toArray('.count-up').forEach(el => {
          const target = Number(el.dataset.target || 0);
          const decimals = Number(el.dataset.decimals || 0);
          const counter = { val: 0 };
          gsap.to(counter, {
            val: target,
            duration: 1.05,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 88%',
              once: true
            },
            onUpdate: () => {
              el.textContent = decimals > 0 ? counter.val.toFixed(decimals) : Math.round(counter.val);
            }
          });
        });
      }, rootRef);
    }, 140);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ctx?.revert();
    };
  }, [reducedMotion]);

  function handleHeroPointer(event) {
    if (reducedMotion || !heroBgRef.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * -14;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * -10;
    heroBgRef.current.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  }

  const activeSlot = SLOT_DETAILS.find(item => item.id === activeSlotId) || SLOT_DETAILS[0];
  const activeSlotMeta = slots.find(item => item.id === activeSlotId) || slots[0];

  const mutedText = 'text-[#284743]';
  const headingText = 'text-[#072B27]';
  const dividerClass = 'border-slate-300/80';
  const textScrim = 'rounded-2xl bg-[#EDEDEB]/80 backdrop-blur-[2px] p-4 sm:p-5';

  return (
    <div ref={rootRef}>
      {!reducedMotion && (
        <div
          ref={progressRef}
          aria-hidden="true"
          className="fixed left-0 top-0 z-40 h-[2px] w-full origin-left scale-x-0 bg-gradient-to-r from-[#0B3B36] via-[#1E8C84] to-teal-400"
        />
      )}

      {/* 1. Full-Screen (100vh) Hero with Clinical Consultation Photo & Text Over It */}
      <section
        onPointerMove={handleHeroPointer}
        className="hero-stage relative z-20 flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[#061E1B] px-6 pb-10 pt-28 text-white sm:px-12 sm:pt-32 lg:px-20"
      >
        <div ref={heroBgRef} className="pointer-events-none absolute inset-0 overflow-hidden transition-transform duration-700 ease-out">
          <img
            src="/assets/hero-consultation.webp"
            srcSet="/assets/hero-consultation-640.webp 640w, /assets/hero-consultation-1024.webp 1024w, /assets/hero-consultation.webp 1600w"
            sizes="100vw"
            alt="Doctor consulting with a patient in a clinical care setting"
            width="1600"
            height="1183"
            fetchPriority="high"
            decoding="async"
            className="hero-bg-image h-full w-full object-cover object-center opacity-60"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#041A17]/95 via-[#072B27]/72 to-[#072B27]/35"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#041A17]/90 via-transparent to-[#041A17]/40"
          />
        </div>

        <div className="hero-stagger relative z-10 mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-teal-300">
            Clinical Diabetes Telemetry
          </p>
        </div>

        <div className="relative z-10 mx-auto my-auto w-full max-w-[1240px] py-8">
          <div className="max-w-3xl">
            <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl lg:leading-[1.02]">
              <span className="block overflow-hidden">
                <span className="hero-line block">Your daily</span>
              </span>
              <span className="block overflow-hidden">
                <span className="hero-line block">glucose care,</span>
              </span>
              <span className="block overflow-hidden">
                <span className="hero-line block text-teal-300">perfected.</span>
              </span>
            </h1>

            <p className="hero-stagger mt-5 max-w-xl text-base leading-relaxed text-teal-50/85 sm:text-lg">
              Sweety brings clinical precision to patient self-monitoring. Log four structured slots per day in{' '}
              <span className="font-semibold text-white">mg/dl</span> and review daily, month-to-date, and monthly
              reports in one calm workspace.
            </p>

            <div className="hero-stagger mt-8 flex flex-wrap items-center gap-6">
              {patient ? (
                <button
                  type="button"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-[#0B3B36] shadow-sm transition-colors hover:bg-teal-50 cursor-pointer"
                  onClick={() => onNavigate('/dashboard')}
                >
                  Open patient dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-[#0B3B36] shadow-sm transition-colors hover:bg-teal-50 cursor-pointer"
                    onClick={() => onNavigate('/login')}
                  >
                    Begin your log
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/login?mode=register')}
                    className="group inline-flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-white/90 transition-colors hover:text-white cursor-pointer"
                  >
                    <span>Create account</span>
                    <LongArrow />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Share one DotField across the content and footer below the hero. */}
      <div className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
          {dotsReady && (
            <Suspense fallback={null}>
              <DotField
                pattern="grid"
                dotRadius={1.45}
                dotSpacing={18}
                gradientFrom="#1E8C84"
                gradientTo="#0B3B36"
                gradientAngle={135}
                cursorRadius={240}
                bulgeStrength={0.6}
                glowColor="#0B3B36"
                glowRadius={160}
                glowIntensity={1.05}
                baseOpacity={0.30}
                waveAmplitude={reducedMotion ? 0 : 1.5}
                sparkle={false}
                interactive={!reducedMotion}
                holdToZoom={!reducedMotion}
                intro={!reducedMotion}
                lightMode
              />
            </Suspense>
          )}
        </div>

        <main className="relative z-10 mx-auto max-w-[1240px] px-4 py-12 sm:px-8 sm:py-16">
        {/* 2. Editorial Statement */}
        <section aria-labelledby="our-approach-heading" className="scroll-reveal py-16 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#1E8C84]">Our approach</p>
          <h2
            id="our-approach-heading"
            className={cn('mx-auto mt-4 max-w-3xl text-3xl font-light leading-tight tracking-tight sm:text-5xl', headingText)}
          >
            Innovating diabetic care through{' '}
            <span className="font-normal text-[#1E8C84]">structured precision</span>, where every patient’s daily
            reading informs longitudinal clarity.
          </h2>
        </section>

        {/* 3. Open Editorial Split Sections (01 - 04, zero cards) */}
        <section aria-label="Clinical system pillars" className="grid gap-24 py-10">
          {/* 01: Four-Slot Daily Protocol */}
          <div className="scroll-reveal grid items-center gap-10 lg:grid-cols-12">
            <div className={cn('grid gap-5 lg:col-span-6', textScrim)}>
              <h3 className={cn('text-3xl font-light tracking-tight sm:text-4xl', headingText)}>
                Four-Slot Daily Protocol
              </h3>
              <p className={cn('max-w-md text-sm leading-relaxed sm:text-base', mutedText)}>
                Each calendar day enforces one validated reading per clinical window, preventing duplicate entries while
                allowing edits and deletions when needed.
              </p>

              <div className={cn('flex flex-wrap gap-x-5 gap-y-2 border-b pb-3', dividerClass)} role="tablist" aria-label="Clinical time slots">
                {slots.map((slot, index) => {
                  const selected = slot.id === activeSlotId;
                  return (
                    <button
                      key={slot.id}
                      ref={el => { tabRefs.current[index] = el; }}
                      type="button"
                      role="tab"
                      tabIndex={selected ? 0 : -1}
                      aria-selected={selected}
                      onClick={() => setActiveSlotId(slot.id)}
                      onKeyDown={event => handleTabKeyDown(event, index)}
                      className={cn(
                        'pb-1 text-xs font-semibold tracking-wide transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700',
                        selected ? 'border-b-2 border-[#0B3B36] text-[#0B3B36]' : mutedText
                      )}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider text-[#1E8C84]">{activeSlot.tag}</span>
                  <span className={cn('tabular-nums', mutedText)}>{activeSlot.window}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className={cn('text-3xl font-light tabular-nums', headingText)}>{activeSlot.value}</span>
                  <span className={cn('text-xs', mutedText)}>mg/dl · {activeSlotMeta.label}</span>
                </div>
                <p className={cn('text-xs', mutedText)}>{activeSlot.note}</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl lg:col-span-6">
              <img
                src="/assets/blood-glucose-testing.webp"
                alt="Sleek digital glucometer and smartphone displaying a 98 mg/dl reading on warm limestone"
                width="1000"
                height="667"
                loading="lazy"
                className="parallax-media h-80 w-full object-cover sm:h-[440px]"
              />
            </div>
          </div>

          {/* 02: Validated Clinical Integrity */}
          <div className="scroll-reveal grid items-center gap-10 lg:grid-cols-12">
            <div className="overflow-hidden rounded-2xl lg:col-span-6">
              <img
                src="/assets/glucose-meters.webp"
                alt="Modern continuous glucose monitor patch and minimalist sensor kit on an architectural clinic surface"
                width="1000"
                height="750"
                loading="lazy"
                className="parallax-media h-80 w-full object-cover sm:h-[420px]"
              />
            </div>

            <div className={cn('grid gap-5 lg:col-span-6 lg:pl-6', textScrim)}>
              <h3 className={cn('text-3xl font-light tracking-tight sm:text-4xl', headingText)}>
                Validated Clinical Integrity
              </h3>
              <p className={cn('max-w-md text-sm leading-relaxed sm:text-base', mutedText)}>
                Both the patient form and the PostgreSQL-backed API enforce whole-number 40–600 mg/dl bounds,
                future-date guards, and per-slot uniqueness during concurrent writes.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate(patient ? '/dashboard' : '/login')}
                  className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#1E8C84] transition-colors hover:text-[#0B3B36] cursor-pointer"
                >
                  <span>Discover</span>
                  <LongArrow />
                </button>
              </div>
            </div>
          </div>

          {/* 03: Three Consistent Report Horizons */}
          <div className="scroll-reveal grid items-center gap-10 lg:grid-cols-12">
            <div className={cn('grid gap-5 lg:col-span-7', textScrim)}>
              <h3 className={cn('text-3xl font-light tracking-tight sm:text-4xl', headingText)}>
                Three Consistent Report Horizons
              </h3>
              <p className={cn('max-w-lg text-sm leading-relaxed sm:text-base', mutedText)}>
                Every selected date computes Daily, Month-to-date, and Previous month statistics from a single consistent
                snapshot—showing count, lowest, highest, and one-decimal average.
              </p>

              <div className="grid grid-cols-1 gap-6 pt-3 sm:grid-cols-3">
                {REPORT_PREVIEW.map(item => (
                  <div key={item.title} className={cn('border-t pt-4', dividerClass)}>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#1E8C84]">{item.title}</p>
                    <p className={cn('mt-2 text-3xl font-light tabular-nums', headingText)}>
                      <span className="count-up" data-target={item.average} data-decimals="1">
                        {item.average.toFixed(1)}
                      </span>{' '}
                      <small className={cn('text-xs font-normal', mutedText)}>mg/dl</small>
                    </p>
                    <p className={cn('mt-1 text-xs tabular-nums', mutedText)}>
                      {item.low}–{item.high} · {item.count} readings
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl lg:col-span-5">
              <img
                src="/assets/diabetes-test-strips.webp"
                alt="Sunlit European preventive clinic desk with a tablet showing glucose trend curves"
                width="1000"
                height="667"
                loading="lazy"
                className="parallax-media h-80 w-full object-cover sm:h-[420px]"
              />
            </div>
          </div>

          {/* 04: Clinical Safeguards & Patient Portal */}
          <div className="scroll-reveal grid items-start gap-12 lg:grid-cols-12">
            <div className={cn('grid gap-4 lg:col-span-7', textScrim)}>
              <h3 className={cn('text-3xl font-light tracking-tight sm:text-4xl', headingText)}>
                Built for Patient Privacy & Auditability
              </h3>
              <div className={cn('mt-2 divide-y border-y', dividerClass)}>
                {CLINICAL_FAQS.map(faq => (
                  <details key={faq.q} className="group py-4">
                    <summary className={cn('flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold', headingText)}>
                      <span>{faq.q}</span>
                      <span className="text-xs text-[#1E8C84] transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className={cn('mt-2.5 text-sm leading-relaxed', mutedText)}>{faq.a}</p>
                  </details>
                ))}
              </div>
            </div>

            <div className={cn('grid gap-5 border-t pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pl-10 lg:pt-0', dividerClass, textScrim)}>
              <h3 className={cn('text-2xl font-light tracking-tight sm:text-3xl', headingText)}>
                Start your clinical log
              </h3>
              <p className={cn('text-sm leading-relaxed', mutedText)}>
                Access your private Sweety glucose portal or create a new patient account in seconds.
              </p>
              <div className="flex flex-wrap items-center gap-5 pt-2">
                <button
                  type="button"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0B3B36] px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#08332E] cursor-pointer"
                  onClick={() => onNavigate(patient ? '/dashboard' : '/login')}
                >
                  {patient ? 'Open dashboard' : 'Patient login'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                {!patient && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/login?mode=register')}
                    className="group inline-flex items-center gap-3 text-xs font-bold uppercase tracking-[0.18em] text-[#0B3B36] transition-colors hover:text-[#1E8C84] cursor-pointer"
                  >
                    <span>Create account</span>
                    <LongArrow />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
        </main>

        <footer className={cn('relative z-10 mx-auto max-w-[1240px] px-4 sm:px-8', headingText)}>
          <div className={cn('flex flex-col justify-between gap-6 border-t py-10 sm:flex-row sm:items-center', dividerClass)}>
            <div>
              <SweetyLockup compact />
              <p className={cn('mt-2.5 text-xs', mutedText)}>
                Clinical Blood Glucose Tracker · Isolated patient records in mg/dl.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
              <button type="button" className="cursor-pointer underline-offset-4 hover:underline" onClick={() => onNavigate('/login')}>
                Patient login
              </button>
              <button
                type="button"
                className="cursor-pointer underline-offset-4 hover:underline"
                onClick={() => onNavigate('/login?mode=register')}
              >
                Create account
              </button>
              <span className={mutedText}>© 2026 Sweety</span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

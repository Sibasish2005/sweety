import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Menu, Pencil, Trash2, X } from 'lucide-react';
import { slots } from '../shared/reading.js';
import { messageFor, request } from './api.js';
import { ReadingForm } from './features/readings/ReadingForm.jsx';
import { Report } from './features/reports/Report.jsx';
import { Button } from '@/components/ui/button.jsx';
import { SweetyLockup } from '@/components/SweetyLogo.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/label.jsx';
import { cn } from '@/lib/utils.js';

const slotLabel = id => slots.find(slot => slot.id === id).label;

export function Dashboard({
  calendar,
  patient,
  onLogout,
  loggingOut = false,
  onNavigate,
  onSessionExpired,
  reducedMotion
}) {
  const [date, setDate] = useState(calendar.today);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('overview');
  const rootRef = useRef(null);
  const menuBtnRef = useRef(null);
  const dateRef = useRef(date);
  dateRef.current = date;
  const animatedRef = useRef(false);

  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const resultKey = `${date}/${revision}`;
  const current = result?.key === resultKey ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    request(`/reports?date=${encodeURIComponent(date)}`, { signal: controller.signal })
      .then(reports => setResult({ key: resultKey, reports }))
      .catch(error => {
        if (!controller.signal.aborted) setResult({ key: resultKey, error: messageFor(error), status: error.status });
      });
    return () => controller.abort();
  }, [date, resultKey]);

  useEffect(() => {
    if (reducedMotion || animatedRef.current || !current?.reports || !rootRef.current) return undefined;
    animatedRef.current = true;
    const ctx = gsap.context(() => {
      gsap.from('.sweety-widget', {
        y: 12,
        opacity: 0,
        duration: 0.4,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity'
      });
    }, rootRef);
    return () => ctx.revert();
  }, [current?.reports, reducedMotion]);

  function selectDate(value) {
    if (!value) return;
    setDate(value);
    setDraft(null);
    setPendingDelete(null);
    setDeleteError('');
    setNotice('');
  }

  function refresh() {
    setRevision(value => value + 1);
  }

  function saved(newDate, message, startedFromDate) {
    if (dateRef.current === startedFromDate) {
      selectDate(newDate);
    } else {
      setDraft(null);
      setPendingDelete(null);
      setDeleteError('');
    }
    refresh();
    setNotice(dateRef.current === newDate ? message : `${message} (${newDate})`);
  }

  function jumpTo(sectionId, navKey) {
    setActiveNav(navKey);
    setSidebarOpen(false);
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  async function deleteReading(id) {
    setDeleting(true);
    setDeleteError('');
    try {
      await request(`/readings/${id}`, { method: 'DELETE' });
      setPendingDelete(null);
      setDraft(previous => (previous?.id === id ? null : previous));
      setNotice('Reading deleted.');
      refresh();
    } catch (error) {
      if (error.status === 401) return onSessionExpired();
      setDeleteError(messageFor(error));
    } finally {
      setDeleting(false);
    }
  }

  const slotCount = current?.reports ? current.reports.daily.count : null;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-300/70 bg-[#EDEDEB]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <a
          href="/"
          onClick={event => {
            event.preventDefault();
            onNavigate?.('/');
          }}
          aria-label="Sweety Clinical home"
          className="flex items-center"
        >
          <SweetyLockup compact />
        </a>
        <Button
          ref={menuBtnRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-expanded={sidebarOpen}
          aria-controls="dashboard-sidebar"
          aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          onClick={() => setSidebarOpen(open => !open)}
          className="h-9 w-9 rounded-full text-[#0B3B36]"
        >
          {sidebarOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </Button>
      </header>

      {sidebarOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-[#072B27]/30 backdrop-blur-[1px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Clinical Left Sidebar */}
      <aside
        id="dashboard-sidebar"
        aria-label="Dashboard navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[260px] flex-col justify-between border-r border-slate-300/80 bg-[#F5F5F3]/95 p-6 transition-transform duration-300 lg:sticky lg:top-0 lg:flex lg:h-screen lg:translate-x-0',
          sidebarOpen ? 'flex translate-x-0 shadow-2xl' : 'hidden -translate-x-full'
        )}
      >
        <div className="grid gap-7">
          <div className="flex items-center justify-between">
            <a
              href="/"
              onClick={event => {
                event.preventDefault();
                onNavigate?.('/');
              }}
              aria-label="Sweety Clinical home"
              className="flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-lg"
            >
              <SweetyLockup compact />
            </a>
          </div>

          <nav className="grid gap-1" aria-label="Workspace sections">
            <button
              type="button"
              onClick={() => jumpTo('section-overview', 'overview')}
              className={cn(
                'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer',
                activeNav === 'overview'
                  ? 'bg-[#0B3B36] text-white'
                  : 'text-[#284743] hover:bg-[#EDEDEB] hover:text-[#072B27]'
              )}
            >
              <span>Overview & reports</span>
            </button>
            <button
              type="button"
              onClick={() => jumpTo('section-readings', 'readings')}
              className={cn(
                'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer',
                activeNav === 'readings'
                  ? 'bg-[#0B3B36] text-white'
                  : 'text-[#284743] hover:bg-[#EDEDEB] hover:text-[#072B27]'
              )}
            >
              <span>Daily readings</span>
              <span className={cn('text-xs tabular-nums', activeNav === 'readings' ? 'text-teal-200' : 'text-[#1E8C84]')}>
                {slotCount === null ? '—' : `${slotCount}/4`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => jumpTo('section-entry', 'entry')}
              className={cn(
                'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors cursor-pointer',
                activeNav === 'entry'
                  ? 'bg-[#0B3B36] text-white'
                  : 'text-[#284743] hover:bg-[#EDEDEB] hover:text-[#072B27]'
              )}
            >
              <span>{draft?.id ? 'Edit reading' : 'Log reading'}</span>
            </button>
          </nav>

          <div className="border-t border-slate-300/70 pt-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#1E8C84]">Selected period</p>
            <p className="mt-1.5 text-sm font-semibold text-[#072B27] tabular-nums">{date}</p>
            <p className="mt-0.5 text-xs text-[#284743] tabular-nums">
              {slotCount === null ? 'Reading count unavailable' : `${slotCount} of 4 daily slots recorded`}
            </p>
          </div>
        </div>

        <div className="grid gap-3 border-t border-slate-300/70 pt-5">
          {patient && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#1E8C84]">Patient</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-[#072B27]">{patient.name}</p>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-full justify-center rounded-full"
              onClick={onLogout}
              disabled={loggingOut}
            >
              Log out
            </Button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="text-center text-xs font-semibold text-[#1E8C84] hover:text-[#0B3B36] hover:underline cursor-pointer"
              >
                Clinical overview
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Open Editorial Workspace — zero boxy cards */}
      <main ref={rootRef} className="w-full px-4 py-5 sm:px-6 lg:px-10 lg:py-7">
        <div
          id="section-overview"
          className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-300/80 pb-5 md:flex-row md:items-end"
        >
          <div>
            <h1 className="text-2xl font-light tracking-tight text-[#072B27] sm:text-4xl sm:leading-[1.04]">
              Glucose log
            </h1>
          </div>

          <div className="flex items-end gap-3 self-start md:self-auto">
            <div className="grid gap-1">
              <Label htmlFor="report-date" className="text-xs font-bold uppercase tracking-wider text-[#284743]">
                Report date
              </Label>
              <Input
                id="report-date"
                type="date"
                max={calendar.today}
                value={date}
                onChange={event => selectDate(event.target.value)}
                className="h-10 w-full min-w-[180px] border-slate-300/90 bg-white/85 sm:w-auto"
              />
            </div>
          </div>
        </div>

        {/* Mobile prioritizes reading entry (order-first) before reports */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <aside id="section-entry" className="order-first grid gap-4 lg:order-last lg:col-span-4 lg:sticky lg:top-7">
            <ReadingForm
              key={draft?.id ?? `new-${date}`}
              draft={draft ?? { date, slot: '', value: '' }}
              today={calendar.today}
              onSave={saved}
              close={() => setDraft(null)}
              onSessionExpired={onSessionExpired}
            />
            {notice && (
              <p
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 lg:ml-7"
                role="status"
              >
                {notice}
              </p>
            )}
          </aside>

          <div className="order-last grid gap-7 lg:order-first lg:col-span-8">
            {!current && (
              <p className="py-4 text-sm font-medium text-[#284743]" role="status">
                Loading reports…
              </p>
            )}

            {current?.error && (
              <div className="border-t border-red-300 pt-4">
                <p className="mb-3 text-sm font-semibold text-[#B91C1C]" role="alert">
                  {current.error}
                </p>
                <Button variant="secondary" className="rounded-full" onClick={current.status === 401 ? onSessionExpired : refresh}>
                  {current.status === 401 ? 'Log in' : 'Try again'}
                </Button>
              </div>
            )}

            {current?.reports && (
              <>
                <Report title="Daily report" report={current.reports.daily} daily />

                <section id="section-readings" className="sweety-widget border-t border-slate-300/80 pt-5" aria-labelledby="readings-heading">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 id="readings-heading" className="text-lg font-semibold text-[#072B27]">
                      Daily readings
                    </h2>
                    <span className="text-xs font-semibold text-[#1E8C84] tabular-nums">
                      {current.reports.daily.count} / 4 slots
                    </span>
                  </div>

                  <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                    {slots.map(slot => {
                      const reading = current.reports.daily.readings.find(item => item.slot === slot.id);
                      return (
                        <li
                          key={slot.id}
                          className="flex items-center justify-between gap-3 border-b border-slate-300/70 py-3.5"
                        >
                          <div className="grid gap-0.5">
                            <strong className="text-sm font-semibold text-[#072B27]">{slot.label}</strong>
                            {reading ? (
                              <span className="text-sm font-semibold text-[#1E8C84] tabular-nums">
                                {reading.value} mg/dl
                              </span>
                            ) : (
                              <span className="text-xs text-slate-500">No reading</span>
                            )}
                          </div>

                          {reading && (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="rounded-full text-[#0B3B36] hover:bg-white/70"
                                aria-label={`Edit ${slot.label} reading`}
                                onClick={() => {
                                  setDraft(reading);
                                  setNotice('');
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="rounded-full text-[#B91C1C] hover:bg-red-50 hover:text-[#991B1B]"
                                aria-label={`Delete ${slot.label} reading`}
                                disabled={deleting}
                                onClick={() => {
                                  setPendingDelete(reading);
                                  setDeleteError('');
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </Button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {pendingDelete && (
                    <div className="mt-4 border-l-2 border-[#B91C1C] pl-4 py-1">
                      <p className="text-sm font-semibold text-[#072B27]">
                        Delete the {slotLabel(pendingDelete.slot)} reading?
                      </p>
                      {deleteError && (
                        <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]" role="alert">
                          {deleteError}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          variant="destructive"
                          size="sm"
                          className="rounded-full"
                          disabled={deleting}
                          onClick={() => deleteReading(pendingDelete.id)}
                        >
                          Delete reading
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-full"
                          disabled={deleting}
                          onClick={() => setPendingDelete(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </section>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <Report title="Month-to-date" report={current.reports.monthToDate} />
                  <Report title="Previous month" report={current.reports.monthly} />
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

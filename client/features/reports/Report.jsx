import { cn } from '@/lib/utils.js';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
const dateObject = date => new Date(`${date}T00:00:00Z`);

export function Report({ title, report, daily = false }) {
  const period = dateFormat.formatRange(dateObject(report.start), dateObject(report.end));

  return (
    <section
      aria-label={title}
      className={cn(
        'sweety-widget',
        daily
          ? 'rounded-2xl bg-[#0B3B36] px-6 py-5 text-white'
          : 'border-t border-slate-300/80 pt-4 text-[#072B27]'
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
        <h2 className={cn('text-lg font-semibold tracking-tight', daily ? 'text-white' : 'text-[#072B27]')}>
          {title}
        </h2>
        <p className={cn('text-xs font-semibold uppercase tracking-wider', daily ? 'text-teal-200' : 'text-[#1E8C84]')}>
          {period}
        </p>
      </div>

      {report.count === 0 ? (
        <div
          className={cn(
            'border-t pt-3 text-sm',
            daily ? 'border-white/15 text-teal-50' : 'border-slate-300/70 text-[#284743]'
          )}
        >
          <strong className="font-semibold">0 readings</strong>
          <p className={cn('mt-0.5 text-xs sm:text-sm', daily ? 'text-teal-100/80' : 'text-[#284743]')}>
            No readings for this period.
          </p>
        </div>
      ) : (
        <dl
          className={cn(
            'grid grid-cols-2 gap-4 border-t pt-4 sm:gap-5',
            daily ? 'border-white/15 sm:grid-cols-4' : 'border-slate-300/70 sm:grid-cols-4'
          )}
        >
          <div>
            <dt className={cn('text-xs font-medium', daily ? 'text-teal-100/80' : 'text-[#284743]')}>Average</dt>
            <dd className="mt-1 text-2xl font-light tracking-tight tabular-nums sm:text-3xl">
              {report.average.toFixed(1)}{' '}
              <small className={cn('text-xs font-normal', daily ? 'text-teal-100/80' : 'text-[#284743]')}>mg/dl</small>
            </dd>
          </div>
          <div>
            <dt className={cn('text-xs font-medium', daily ? 'text-teal-100/80' : 'text-[#284743]')}>Lowest</dt>
            <dd className="mt-1 text-2xl font-light tracking-tight tabular-nums sm:text-3xl">
              {report.lowest}{' '}
              <small className={cn('text-xs font-normal', daily ? 'text-teal-100/80' : 'text-[#284743]')}>mg/dl</small>
            </dd>
          </div>
          <div>
            <dt className={cn('text-xs font-medium', daily ? 'text-teal-100/80' : 'text-[#284743]')}>Highest</dt>
            <dd className="mt-1 text-2xl font-light tracking-tight tabular-nums sm:text-3xl">
              {report.highest}{' '}
              <small className={cn('text-xs font-normal', daily ? 'text-teal-100/80' : 'text-[#284743]')}>mg/dl</small>
            </dd>
          </div>
          <div>
            <dt className={cn('text-xs font-medium', daily ? 'text-teal-100/80' : 'text-[#284743]')}>Readings</dt>
            <dd className="mt-1 text-2xl font-light tracking-tight tabular-nums sm:text-3xl">{report.count}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

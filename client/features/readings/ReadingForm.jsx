import { useEffect, useRef, useState } from 'react';
import { readingErrors, slots } from '../../../shared/reading.js';
import { messageFor, request } from '../../api.js';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Label } from '@/components/ui/label.jsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select.jsx';

export function ReadingForm({ draft, today, close, onSave, onSessionExpired }) {
  const [values, setValues] = useState(draft);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(null);
  const dateField = useRef(null);

  useEffect(() => {
    if (draft.id) dateField.current?.focus();
  }, [draft.id]);

  function change(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
    setErrors(previous => ({ ...previous, [name]: undefined, form: undefined }));
  }

  function changeSlot(slotValue) {
    setValues(previous => ({ ...previous, slot: slotValue }));
    setErrors(previous => ({ ...previous, slot: undefined, form: undefined }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const problems = readingErrors(values, today);
    setErrors(problems);
    if (Object.keys(problems).length) return;

    const startedFromDate = draft.date;
    setBusy(true);
    try {
      const payload = { date: values.date, slot: values.slot, value: values.value };
      if (draft.id) {
        payload.version = conflict?.version ?? draft.version;
      }
      const result = await request(draft.id ? `/readings/${draft.id}` : '/readings', {
        method: draft.id ? 'PATCH' : 'POST',
        data: payload
      });
      setConflict(null);
      onSave(result.reading.date, draft.id ? 'Reading updated.' : 'Reading added.', startedFromDate);
    } catch (error) {
      if (error.status === 401) return onSessionExpired();
      if (error.status === 409 && error.currentReading) {
        setConflict(error.currentReading);
      }
      setErrors({ [error.field || 'form']: messageFor(error) });
    } finally {
      setBusy(false);
    }
  }

  function useLatestValue() {
    if (!conflict) return;
    setValues({
      id: conflict.id,
      date: conflict.date,
      slot: conflict.slot,
      value: String(conflict.value),
      version: conflict.version
    });
    setErrors({});
  }

  function errorProps(name) {
    return { 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `${name}-error` : undefined };
  }

  function fieldError(name) {
    return (
      errors[name] && (
        <small className="block text-xs font-semibold text-[#B91C1C]" id={`${name}-error`} role="alert">
          {errors[name]}
        </small>
      )
    );
  }

  return (
    <section
      className="sweety-widget border-t border-slate-300/80 pt-5 lg:border-t-0 lg:border-l lg:border-slate-300/80 lg:pl-7 lg:pt-0"
      aria-labelledby="form-heading"
    >
      <div className="mb-5 border-b border-slate-300/70 pb-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="form-heading" className="text-lg font-semibold text-[#072B27]">
            {draft.id ? 'Edit reading' : 'Add reading'}
          </h2>
          <span className="text-xs font-bold uppercase tracking-wider text-[#1E8C84]">
            {draft.id ? 'Editing' : '40–600 mg/dl'}
          </span>
        </div>
        <p className="mt-1 text-sm text-[#284743]">
          Record one reading per daily time slot.
        </p>
      </div>

      <form noValidate onSubmit={submit} className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="reading-date" className="text-[#072B27]">Date</Label>
          <Input
            id="reading-date"
            ref={dateField}
            required
            name="date"
            type="date"
            max={today}
            disabled={busy}
            value={values.date}
            onChange={change}
            className="h-11 border-slate-300/90 bg-white/85"
            {...errorProps('date')}
          />
          {fieldError('date')}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="reading-slot" className="text-[#072B27]">Time slot</Label>
          <Select value={values.slot} onValueChange={changeSlot} disabled={busy}>
            <SelectTrigger id="reading-slot" className="h-11 border-slate-300/90 bg-white/85" {...errorProps('slot')}>
              <SelectValue placeholder="Select a time slot" />
            </SelectTrigger>
            <SelectContent>
              {slots.map(slot => (
                <SelectItem key={slot.id} value={slot.id}>
                  {slot.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {fieldError('slot')}
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="reading-value" className="text-[#072B27]">Glucose value (mg/dl)</Label>
          <Input
            id="reading-value"
            required
            name="value"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 104"
            disabled={busy}
            className="h-11 border-slate-300/90 bg-white/85 tabular-nums"
            value={values.value}
            onChange={change}
            {...errorProps('value')}
            aria-describedby={errors.value ? 'value-error' : 'value-hint'}
          />
          {errors.value ? (
            fieldError('value')
          ) : (
            <small id="value-hint" className="text-xs text-[#284743]">
              Whole number from 40 to 600.
            </small>
          )}
        </div>

        {errors.form && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C]" role="alert">
            <p>{errors.form}</p>
            {conflict && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" className="h-8 rounded-full" onClick={useLatestValue}>
                  Load latest ({conflict.value} mg/dl)
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <Button
            type="submit"
            disabled={busy}
            className="h-10 rounded-full bg-[#0B3B36] px-6 text-white hover:bg-[#08332E]"
          >
            {draft.id ? 'Save changes' : 'Save reading'}
          </Button>
          {draft.id && (
            <Button variant="secondary" type="button" className="h-10 rounded-full" onClick={close} disabled={busy}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}

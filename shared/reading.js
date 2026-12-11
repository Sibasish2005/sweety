export const slots = [
  { id: 'morning', label: 'Morning (fasting)' },
  { id: 'breakfast', label: 'After breakfast' },
  { id: 'lunch', label: 'After lunch' },
  { id: 'dinner', label: 'After dinner' }
];

export function calendarDate(value) {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) ||
      value.startsWith('0000')) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

export function readingErrors({ date, slot, value } = {}, today) {
  const errors = {};
  if (!calendarDate(date)) errors.date = 'Enter a valid date.';
  else if (date > today) errors.date = 'Date cannot be in the future.';
  if (!slots.some(entry => entry.id === slot)) errors.slot = 'Select one of the four time slots.';
  const input = typeof value === 'string' ? value.trim() : value;
  if (input == null || input === '') errors.value = 'Please enter a glucose value.';
  else if (
    !(typeof input === 'number' || (typeof input === 'string' && /^[0-9]+$/.test(input))) ||
    !Number.isInteger(Number(input)) || Number(input) < 40 || Number(input) > 600
  ) {
    errors.value = 'Enter a whole number from 40 to 600 mg/dl.';
  }
  return errors;
}

import { calendarDate } from '../../shared/reading.js';
import { HttpError } from './http.js';

export function createToday(timeZone, clock = () => new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  });
  return () => {
    const fields = Object.fromEntries(formatter.formatToParts(clock()).map(part => [part.type, part.value]));
    return `${fields.year.padStart(4, '0')}-${fields.month}-${fields.day}`;
  };
}

export function selectedDate(input, today) {
  if (!calendarDate(input)) throw new HttpError(400, 'Enter a valid date.', 'date');
  if (input > today) throw new HttpError(400, 'Date cannot be in the future.', 'date');
  return input;
}

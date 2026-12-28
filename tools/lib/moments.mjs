const isoForm = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(Z|UTC|[+-]\d{2}:?\d{2})?)?$/i;
const mailForm = /^(?:[A-Z][a-z]{2}, )?\d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}(?::\d{2})? (?:GMT|UTC|[+-]\d{4})$/;

/** Gives YYYY-MM-DDTHH:MM:SSZ from an ISO 8601 text, a mail date, or seconds or milliseconds since 1970. */
export function toMoment(value) {
  const time = typeof value === 'number' ? fromCount(value) : fromText(String(value).trim());
  if (time === undefined || Number.isNaN(time)) return undefined;
  const moment = new Date(time);
  if (Number.isNaN(moment.getTime())) return undefined;
  return moment.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// Counts above 100 000 000 000 are milliseconds: as seconds they would lie after the year 5000.
function fromCount(count) {
  return Math.abs(count) > 1e11 ? count : count * 1000;
}

function fromText(text) {
  if (/^-?\d{9,14}(\.\d+)?$/.test(text)) return fromCount(Number(text));
  // The basic ISO form without separators: 20261218 or 20261218T143000Z.
  const basic = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/.exec(text);
  if (basic) {
    const [, year, month, date, hour = '00', minute = '00', second = '00'] = basic;
    return Date.parse(`${year}-${month}-${date}T${hour}:${minute}:${second}Z`);
  }
  const iso = isoForm.exec(text);
  if (iso) {
    const [, day, clock = '00:00', second = '00', zone = 'Z'] = iso;
    const offset = /^(z|utc)$/i.test(zone) ? 'Z' : zone.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
    return Date.parse(`${day}T${clock}:${second}${offset}`);
  }
  return mailForm.test(text) ? Date.parse(text) : undefined;
}

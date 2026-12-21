import { State } from '../pto.types';

// PTO dates are local calendar dates, independent of time zone and DST.
export const iso = (d: Date) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'),
  String(d.getDate()).padStart(2,'0')].join('-');
export const todayISO = () => iso(new Date());
export const parseDate = (s?: string) => s ? new Date(s + 'T00:00:00') : null;
export function prevDay(date: string) {
  const d = parseDate(date)!;
  d.setDate(d.getDate()-1);
  return iso(d);
}
export const fmt = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const serial = (d: Date) => Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) / 86400000;
export const daysBetween = (a: Date,b: Date) => Math.max(0, serial(b)-serial(a));

export function accrualEvents(st: State, year: number) {
  const opening = new Date(year-1,11,31);
  const closing = new Date(year,11,31);
  const anchor = parseDate(st.startDate)!;
  const events: { date: string; amount: number }[] = [];
  const hours = st.hoursPerPeriod || 0;
  if (st.mode === 'perYear' || st.period === 'monthly' || st.period === 'semiMonthly') {
    let last = anchor > opening ? anchor : opening;
    for (let month=0; month<12; month++) {
      const end = new Date(year,month+1,0);
      if (end < anchor) continue;
      const mid = new Date(year,month,15);
      if (st.mode === 'perYear') {
        const amount = st.hoursPerYear * daysBetween(last,end) / daysBetween(opening,closing);
        events.push({date:iso(end),amount});
      } else {
        if (st.period === 'semiMonthly' && mid >= anchor) {
          events.push({date:iso(mid),amount:mid > anchor ? hours : 0});
        }
        events.push({date:iso(end),amount:end > anchor ? hours : 0});
      }
      last = end;
    }
  } else {
    // Do not restart the pay cycle on New Year's Day.
    const step = st.period === 'weekly' ? 7 : st.period === 'biweekly' ? 14 :
      Math.max(1, Math.floor(st.customDays || 14));
    const next = new Date(anchor);
    next.setDate(next.getDate() + step * (Math.floor(daysBetween(anchor,opening)/step)+1));
    while (next <= closing) {
      events.push({date:iso(next), amount:hours});
      next.setDate(next.getDate()+step);
    }
  }
  // A partial last period closes the PTO year without an extra payday.
  if (events.at(-1)?.date !== iso(closing)) events.push({date:iso(closing),amount:0});
  return events;
}

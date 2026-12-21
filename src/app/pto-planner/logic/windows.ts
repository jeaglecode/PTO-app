import { Entry, State } from '../pto.types';
import { accrualEvents, prevDay } from './accrual';

export interface WindowRow {
  start: string;         // inclusive
  endDisplay: string;    // exclusive-1 day, for display
  accrualDate: string;   // accrual event date
  startBal: number;
  items: Entry[];
  remaining: number[]; // aligned with items in chronological order
  used: number;
  computed: number;
  key: string;           // ISO of accrual date
  endBal: number;
}

export function entriesSorted(st: State): Entry[] {
  return [...st.entries]
    .filter(e => !!e.date)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function buildWindows(st: State, year: number): WindowRow[] {
  const entries = entriesSorted(st);
  let start = (year - 1) + '-12-31';
  let balance = st.startBal;
  return accrualEvents(st,year).map(({date,amount}) => {
    const items = entries.filter(e => e.date >= start && e.date < date);
    const startBal = balance;
    let used = 0;
    // The opening balance includes the accrual posted at the start of this
    // window. Apply a reset before the first entry on or after its date.
    const cap = st.carryCap;
    let resetPending = start <= st.carryReset && st.carryReset < date;
    const remaining = items.map(entry => {
      if (resetPending && entry.date >= st.carryReset && cap != null) {
        balance = Math.min(balance, cap);
        resetPending = false;
      }
      const hours = Number(entry.hours || 0);
      used += hours;
      balance -= hours;
      return balance;
    });
    if (resetPending && cap != null) balance = Math.min(balance, cap);
    balance += Number(st.overrides[date] ?? amount);
    const row = { start, endDisplay:prevDay(date), accrualDate:date, startBal,
      items, remaining, used, computed:amount, key:date, endBal:balance };
    start = date;
    return row;
  });
}

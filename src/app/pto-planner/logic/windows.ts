import { Entry, State } from '../pto.types';
import { accrualEvents, prevDay } from './accrual';

export interface WindowRow {
  start: string;         // inclusive
  endDisplay: string;    // exclusive-1 day, for display
  accrualDate: string;   // accrual event date
  startBal: number;
  items: Entry[];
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
    const used = items.reduce((sum,e) => sum + Number(e.hours || 0),0);
    const startBal = balance;
    // A cap applies once, at the beginning of the reset day. Accruals
    // after that date may grow past the carryover limit.
    if (st.carryCap != null && start <= st.carryReset && st.carryReset < date) {
      const before = items.filter(e => e.date < st.carryReset)
        .reduce((sum,e) => sum + Number(e.hours || 0),0);
      balance -= Math.max(0,balance - before - st.carryCap);
    }
    balance += Number(st.overrides[date] ?? amount) - used;
    const row = { start, endDisplay:prevDay(date), accrualDate:date, startBal,
      items, used, computed:amount, key:date, endBal:balance };
    start = date;
    return row;
  });
}

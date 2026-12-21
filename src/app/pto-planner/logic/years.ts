import { State } from '../pto.types';
import { buildWindows } from './windows';

export function ptoYear(date: string): number {
  return Number(date.slice(0, 4)) + (date.endsWith('-12-31') ? 1 : 0);
}
export const firstDay = (year: number) => (year - 1) + '-12-31';
export const lastDay = (year: number) => year + '-12-30';

export function firstYear(plan: State) {
  return plan.entries.reduce((year, e) => {
    const y = ptoYear(e.date);
    return y >= 1900 && y < year ? y : year;
  }, Math.min(plan.firstPlanYear ?? Infinity, ptoYear(plan.startDate)));
}

// Keep the original entries and overrides in the saved plan. A projection is
// always calculated from that source, never from a previously rolled balance.
export function project(plan: State, selected: number) {
  const initial = firstYear(plan);
  let balance = plan.startBal;
  let rules = plan;
  for (let year = initial; year <= selected; year++) {
    const start = firstDay(year);
    const changes = plan.yearRules?.[year];
    rules = { ...rules, ...changes };
    const reset = rules.carryReset?.slice(5) || '01-01';
    const view: State = {
      ...rules, startBal: balance,
      carryReset: reset === '12-31' ? start :
        reset === '02-29' && new Date(year,1,29).getMonth() !== 1 ? year + '-02-28' : year + '-' + reset,
      entries: plan.entries.filter(e => e.date >= start && e.date <= lastDay(year))
    };
    const rows = buildWindows(view, year);
    const closing = rows.at(-1)?.endBal ?? balance;
    if (year === selected) return { view, rows, closing };
    balance = closing;
  }
  throw new Error('Year precedes this plan');
}

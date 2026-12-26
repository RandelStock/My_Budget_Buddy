import { nothing, type Item } from '../../shared/decisions.ts';
import { money, project, type Level } from '../../shared/engine.ts';
import { SLOTS } from './charts.tsx';
import { inMonth, Risk } from './ui.tsx';

const RANK: Record<Level, number> = { low: 0, medium: 1, high: 2 }, r2 = (n: number) => Math.round(n * 100) / 100;
export function Compare({ items, slots }: { items: Item[]; slots: (string | null)[] }) {
  const L = slots.flatMap((id, i) => { const x = items.find(y => y.s.id === id); return x ? [{ ...x, letter: SLOTS[i] }] : []; }), H = L[0]?.r.horizon ?? 12;
  const five = (x: Item) => r2(project(x.v)[60].total - project(nothing(x.v))[60].total), did = (x: Item) => x.v.price > 0 || x.v.upkeep > 0 || x.v.goal > 0;
  // [label, value to show, number where lower is better (null: no winner)]
  const rows: [string, (x: Item) => React.ReactNode, ((x: Item) => number) | null][] = [
    ['Total cost', x => x.v.price > 0 ? money(x.r.totalCost) : '—', L.every(x => x.v.price > 0) ? x => x.r.totalCost : null],
    ['Total interest', x => money(x.r.interest), x => x.r.interest],
    ['Needed at once', x => money(x.r.upfront), x => x.r.upfront],
    ['Taken from each month', x => money(x.r.monthlyImpact), x => x.r.monthlyImpact],
    ['Free in the tightest month', x => money(x.r.monthlyLeft), x => -x.r.monthlyLeft],
    ['Lowest point of your money', x => money(x.r.lowest), x => -x.r.lowest],
    [`Money after ${H} months`, x => money(x.r.end.total), x => -x.r.end.total],
    [`Still owed after ${H} months`, x => money(x.r.end.owed), x => x.r.end.owed],
    ['Time required', x => did(x) ? inMonth(x.r.doneMonth) : '—', L.every(did) ? x => x.r.doneMonth < 0 ? 999 : x.r.doneMonth : null],
    ['Last payment', x => x.r.paidOffMonth ? `Month ${x.r.paidOffMonth}` : 'None', null],
    ['Room to move each month', x => x.r.flexibility, null],
    ['Risk', x => <Risk level={x.r.risk} />, x => RANK[x.r.risk]],
    ['After 5 years, against changing nothing', x => { const n = five(x); return n === 0 ? 'Same' : `${money(Math.abs(n))} ${n > 0 ? 'more' : 'less'}`; }, x => -five(x)],
  ];
  return <div className="scroll"><table className="grid cmp"><thead><tr><th>Compare</th>{L.map(x => <th key={x.s.id}>{x.letter} · {x.s.title}</th>)}</tr></thead><tbody>{rows.map(([t, show, rank]) => { const n = rank ? L.map(rank) : [], best = Math.min(...n), win = n.length > 1 && n.some(k => k !== best); return <tr key={t}><th>{t}</th>{L.map((x, i) => <td key={x.s.id} className={win && n[i] === best ? 'best' : ''}>{show(x)}{win && n[i] === best && <small>Best</small>}</td>)}</tr>; })}</tbody></table></div>;
}

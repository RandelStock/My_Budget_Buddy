import { strFromU8, unzipSync } from 'fflate';

export type Cell = string | number | boolean | '';
const ent = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[n]);
const attr = (tag: string, n: string) => { const m = tag.match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`)); return m ? ent(m[1]) : ''; };
const texts = (x: string) => [...x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => ent(m[1])).join('');
const col = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// Reads saved values (not formulas) from an .xlsx file. Dates come back as Excel serial numbers.
export function readXlsx(file: Uint8Array): Map<string, Cell[][]> {
  const zip = unzipSync(file, { filter: f => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name) });
  const get = (n: string) => zip[n] ? strFromU8(zip[n]) : '';
  const shared = [...get('xl/sharedStrings.xml').matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\s*\/>/g)].map(m => texts(m[1] ?? ''));
  const rel = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]*)>/g)].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/')]));
  const out = new Map<string, Cell[][]>();
  for (const m of get('xl/workbook.xml').matchAll(/<sheet\s([^>]*)>/g)) {
    const rows: Cell[][] = [];
    for (const r of get(rel.get(attr(m[1], 'r:id')) ?? '').matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row: Cell[] = [];
      for (const c of (r[2] ?? '').matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = attr(c[1], 't'), v = c[2]?.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1];
        row[col(attr(c[1], 'r'))] = t === 'inlineStr' ? texts(c[2] ?? '') : v === undefined ? '' : t === 's' ? shared[+v] ?? '' : t === 'b' ? v === '1' : t === 'str' || t === 'e' ? ent(v) : Number(v);
      }
      rows[+attr(r[1], 'r') - 1] = Array.from(row, x => x ?? '');
    }
    out.set(attr(m[1], 'name'), Array.from(rows, x => x ?? []));
  }
  return out;
}

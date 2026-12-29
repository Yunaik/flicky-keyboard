import type { Demo } from './functions';
import { DEMOS } from './functions';

export const START = '<!-- functions: written by npm run functions -->';
export const END = '<!-- end of functions -->';

/** From the folder of the page with the tables. */
export function videoOf({ id }: Demo): string {
  return `functions/${id}.gif`;
}

function row(demo: Demo): string {
  return `| **${demo.title}**<br>${demo.how} | <img src="${videoOf(demo)}" width="260" alt="${demo.title}"> |`;
}

/** The part of docs/functions.md that lists every function with its video. */
export function functionTables(): string {
  const groups = [...new Set(DEMOS.map(({ group }) => group))];
  const tables = groups.map((group) =>
    [`### ${group}`, '', '| Function | Video |', '| --- | --- |', ...DEMOS.filter((demo) => demo.group === group).map(row)].join('\n'));
  return [START, ...tables, END].join('\n\n');
}

/** Puts the current tables between the two marks of a page. */
export function withTables(page: string): string {
  const [start, end] = [page.indexOf(START), page.indexOf(END)];
  if (start < 0 || end < start) throw new Error('the page has no place for the functions');
  return page.slice(0, start) + functionTables() + page.slice(end + END.length);
}

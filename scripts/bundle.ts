import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';

const IMPORT = /^import \{([^}]*)\} from '([^']+)';$/gm;
const EXPORT = /^export (?=(?:function|const|class) (\w+))/gm;

/** Joins a TypeScript file and its imports to one plain script, because the phones load no modules. */
export function bundle(entry: string, name: string): string {
  const numbers = new Map<string, number>();
  const parts: string[] = [];
  const add = (file: string): number => {
    const known = numbers.get(file);
    if (known === -1) throw new Error(`${file} imports itself through another file`);
    if (known !== undefined) return known;
    numbers.set(file, -1);
    const plain = stripTypeScriptTypes(readFileSync(file, 'utf8')).replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n');
    const linked = plain.replace(IMPORT, (_line, names, path) => `const {${names.replaceAll(' as ', ': ')}} = part${add(`${join(dirname(file), path)}.ts`)};`);
    const exported = [...linked.matchAll(EXPORT)].map(([, word]) => word);
    const script = linked.replace(EXPORT, '');
    if (/^(?:import|export)\b/m.test(script)) throw new Error(`${file} has an import or export that the bundler cannot read`);
    const number = parts.length;
    parts.push(`const part${number} = (() => {\n${script.trim()}\nreturn { ${exported.join(', ')} };\n})();`);
    numbers.set(file, number);
    return number;
  };
  const last = add(entry);
  return `'use strict';\nvar ${name} = (() => {\n${parts.join('\n')}\nreturn part${last};\n})();\n`;
}

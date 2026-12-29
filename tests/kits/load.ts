import { existsSync, readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KITS = pathToFileURL(join(import.meta.dirname, 'kits.ts')).href;

/** ArkTS imports types like values; Node looks for all of them, so those that only types use are left out. */
function withoutTypeImports(code: string): string {
  const body = code.replace(/^import .*$/gm, '');
  return code.replace(/^import \{(.*)\} from (.*)$/gm, (_line, names: string, from: string) => {
    const used = names.split(',').map((name) => name.trim()).filter((name) => new RegExp(`\\b${name}\\b`).test(body));
    return used.length === 0 ? '' : `import { ${used.join(', ')} } from ${from}`;
  });
}

/** Loads the .ets files without screens in Node, with kits.ts in place of the system and the Rust library. */
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@kit.') || specifier === 'libflicky.so') return { url: KITS, shortCircuit: true };
    if (!specifier.startsWith('.') || context.parentURL?.endsWith('.ets') !== true) return next(specifier, context);
    const isScreenFile = existsSync(new URL(`${specifier}.ets`, context.parentURL));
    return next(`${specifier}${isScreenFile ? '.ets' : '.ts'}`, context);
  },
  load(url, context, next) {
    if (!url.endsWith('.ets')) return next(url, context);
    const code = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'));
    return { format: 'module', source: withoutTypeImports(code), shortCircuit: true };
  },
});

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withTables } from '../demos/table';

const PAGE = join(import.meta.dirname, '../docs/functions.md');
writeFileSync(PAGE, withTables(readFileSync(PAGE, 'utf8')));

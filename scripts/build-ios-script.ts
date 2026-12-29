import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundle } from './bundle';

export const BRIDGE = join(import.meta.dirname, '../bridge/bridge.ts');
export const SCRIPT = join(import.meta.dirname, '../ios/Resources/flicky.js');

if (import.meta.main) writeFileSync(SCRIPT, bundle(BRIDGE, 'flicky'));

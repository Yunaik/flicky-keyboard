import type { Shape } from '../entry/src/main/ets/engine/layout';

export function shapeOf(columns: number, bottomRow: boolean): Shape {
  return { columns, bottomRow, numberRow: false, periodKey: false, letters: { en: 'qwerty', de: 'qwertz' } };
}

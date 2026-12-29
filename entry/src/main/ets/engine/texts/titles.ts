import type { ThemeName } from '../theme';
import { themeLabel } from '../theme';
import type { Texts } from './texts';

/** Themes have the same names everywhere, except for the two that the user fills. */
export function themeTitle(name: ThemeName, { myColour, myPhoto }: Texts): string {
  switch (name) {
    case 'color':
      return myColour;
    case 'photo':
      return myPhoto;
    default:
      return themeLabel(name);
  }
}

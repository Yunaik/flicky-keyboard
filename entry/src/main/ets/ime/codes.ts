// Numbers of the HarmonyOS API, because phones with HarmonyOS 5.0 do not know the names of the newer ones.
const NUMBER_PATTERNS: number[] = [
  2, // PATTERN_NUMBER
  3, // PATTERN_PHONE
  4, // PATTERN_DATETIME
  8, // PATTERN_PASSWORD_NUMBER
  9, // PATTERN_PASSWORD_SCREEN_LOCK
  12, // PATTERN_NUMBER_DECIMAL
  13, // PATTERN_ONE_TIME_CODE
  15, // PATTERN_ONE_TIME_CODE_NUMBER
];
/** Not FOLD_STATUS_FOLDED_WITH_SECOND_HALF_FOLDED, 22, which shows one flat panel. */
const HALF_FOLDED: number[] = [
  3, // FOLD_STATUS_HALF_FOLDED
  13, // FOLD_STATUS_HALF_FOLDED_WITH_SECOND_EXPANDED
  21, // FOLD_STATUS_EXPANDED_WITH_SECOND_HALF_FOLDED
  23, // FOLD_STATUS_HALF_FOLDED_WITH_SECOND_HALF_FOLDED
];

/** Whether a field with this input pattern opens with digits. */
export function takesNumbers(pattern: number): boolean {
  return NUMBER_PATTERNS.includes(pattern);
}

/** Whether a hinge under the keyboard is half folded. */
export function isHalfFolded(foldStatus: number): boolean {
  return HALF_FOLDED.includes(foldStatus);
}

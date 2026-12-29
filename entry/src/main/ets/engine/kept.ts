/** Gives the last result again while the inputs are the same, so that a screen can tell by identity what changed. */
export function kept<Inputs extends unknown[], Result>(make: (...inputs: Inputs) => Result): (...inputs: Inputs) => Result {
  let last: { inputs: Inputs; result: Result } | null = null;
  return (...inputs) => {
    const known = last;
    if (known !== null && inputs.every((input, i) => input === known.inputs[i])) return known.result;
    last = { inputs, result: make(...inputs) };
    return last.result;
  };
}

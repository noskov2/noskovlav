/** Cote -> probabilitati implicite, eliminarea marjei, value. */

/** Metoda proportionala: p_i = (1/o_i) / suma(1/o) * total. */
export function removeMargin(odds: number[], total = 1): number[] {
  const inv = odds.map((o) => 1 / o);
  const s = inv.reduce((a, b) => a + b, 0);
  return inv.map((x) => (x / s) * total);
}

export function margin(odds: number[], total = 1): number {
  return odds.reduce((a, o) => a + 1 / o, 0) / total - 1;
}

/** value = prob_proprie * cota - 1 */
export function value(prob: number, odds: number): number {
  return prob * odds - 1;
}

export const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

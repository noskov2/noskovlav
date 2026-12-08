/** Model Poisson (cu corectia Dixon-Coles pentru scoruri mici) pentru fotbal. */

export function poissonPmf(k: number, lambda: number): number {
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

/** Negativ binomiala (pentru cornere: variatia e mai mare decat media). */
export function negBinPmf(k: number, mean: number, dispersion: number): number {
  // varianta = mean + mean^2 / r
  const r = dispersion;
  const p = r / (r + mean);
  let logC = 0;
  for (let i = 1; i <= k; i++) logC += Math.log((r + i - 1) / i);
  return Math.exp(logC + r * Math.log(p) + k * Math.log(1 - p));
}

/** P(total > line) pentru o linie .5 (ex. 9.5). */
export function probOver(line: number, pmf: (k: number) => number, maxK = 40): number {
  let under = 0;
  for (let k = 0; k <= Math.floor(line); k++) under += pmf(k);
  return Math.max(0, Math.min(1, 1 - under));
}

export interface MatchProbs {
  home: number;
  draw: number;
  away: number;
  gg: number;
  over25: number;
  matrix: number[][];
}

const tau = (i: number, j: number, lh: number, la: number, rho: number) => {
  if (i === 0 && j === 0) return 1 - lh * la * rho;
  if (i === 0 && j === 1) return 1 + lh * rho;
  if (i === 1 && j === 0) return 1 + la * rho;
  if (i === 1 && j === 1) return 1 - rho;
  return 1;
};

export function scoreMatrix(lh: number, la: number, rho = -0.06, max = 10): MatchProbs {
  const m: number[][] = [];
  let total = 0;
  for (let i = 0; i <= max; i++) {
    m[i] = [];
    for (let j = 0; j <= max; j++) {
      const p = poissonPmf(i, lh) * poissonPmf(j, la) * tau(i, j, lh, la, rho);
      m[i][j] = p;
      total += p;
    }
  }
  let home = 0, draw = 0, away = 0, gg = 0, over25 = 0;
  for (let i = 0; i <= max; i++)
    for (let j = 0; j <= max; j++) {
      const p = m[i][j] / total;
      m[i][j] = p;
      if (i > j) home += p;
      else if (i === j) draw += p;
      else away += p;
      if (i > 0 && j > 0) gg += p;
      if (i + j > 2) over25 += p;
    }
  return { home, draw, away, gg, over25, matrix: m };
}

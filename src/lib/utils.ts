import { type ClassValue, clsx } from 'clsx';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatNumber(num: number): string {
  if (num >= 1_000_000_000) {
    return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  }
  if (num >= 1_000_000) {
    return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return num.toString();
}

/** Short verdict label for a 0 to 100 audience score. */
export function verdictLabel(score: number): string {
  if (score >= 85) return 'Looks real';
  if (score >= 75) return 'Mostly real';
  if (score >= 50) return 'Partly real';
  if (score >= 30) return 'Mostly fake';
  return 'Almost all fake';
}

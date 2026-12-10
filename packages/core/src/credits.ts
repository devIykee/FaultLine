/** Credit meter rule (B6): slow polling before the hackathon key runs dry. The G4 stream never stops. */
export interface CreditState {
  creditsToday: number;
  dailyCap: number;
  remainingMonthly: number | null;
  /** Average credits a day over recent days. */
  dailyRate: number;
  daysLeft: number;
}

export function slowdownFactor(s: CreditState): { factor: number; reasons: string[] } {
  let factor = 1;
  const reasons: string[] = [];
  if (s.creditsToday > s.dailyCap) {
    factor *= 2;
    reasons.push(`over the daily cap of ${s.dailyCap}`);
  }
  if (s.remainingMonthly != null && s.remainingMonthly < s.dailyRate * s.daysLeft) {
    factor *= 2;
    reasons.push('remaining credits would run out before the end of the month');
  }
  return { factor, reasons };
}

export const WS_MESSAGE_CREDIT = 0.1;

export function daysUntil(now: number, endIso = '2026-12-31T23:59:59Z'): number {
  return Math.max(0, (Date.parse(endIso) - now) / 86_400_000);
}

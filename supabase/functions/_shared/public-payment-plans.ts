export const PUBLIC_PLANS = {
  day: { title: '1 day', amount: 1, days: 1 },
  week: { title: '7 days', amount: 5, days: 7 },
  month: { title: 'Monthly · 30 days', amount: 10, days: 30 },
  lifetime: { title: 'Lifetime', amount: 25, days: null },
} as const;

export function paymentMatches(order: { track_id: string; amount: number | string; currency: string }, payment: { track_id?: unknown; amount?: unknown; currency?: unknown; status?: unknown }): boolean {
  return String(payment.track_id) === order.track_id && Number(payment.amount) === Number(order.amount)
    && payment.currency === order.currency && String(payment.status).toLowerCase() === 'paid';
}
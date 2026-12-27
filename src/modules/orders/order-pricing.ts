import { round1, round2 } from '../../common/serialize';

/**
 * Order pricing rules, identical to frontend/src/data/orders.ts:
 * computedTotal = factory: materialCost + operationCost
 *                 client:  minutePrice x minutes
 * discountAmount = computed - final (negative means final > computed)
 * discountPercent = discount / computed * 100, one decimal
 */
export function discountOf(computedTotal: number, finalTotal: number) {
  const amount = round2(computedTotal - finalTotal);
  const percent = computedTotal > 0 ? round1((amount / computedTotal) * 100) : 0;
  return { amount, percent };
}

export interface PricingInput {
  source: 'factory' | 'client';
  materialCost?: number | null;
  operationCost?: number | null;
  minutePrice?: number | null;
  minutes?: number | null;
  /** explicit computed total wins over the derived one when provided */
  computedTotal?: number | null;
  finalTotal?: number | null;
  discountAmount?: number | null;
  discountPercent?: number | null;
}

export interface Pricing {
  computedTotal: number;
  discountAmount: number;
  discountPercent: number;
  finalTotal: number;
}

/**
 * Derive the third value from whichever two the caller gave:
 * - finalTotal given      -> discount = computed - final
 * - discountAmount given  -> final = computed - discount
 * - discountPercent given -> final = computed * (1 - percent/100)
 * - none given            -> final = computed, discount = 0
 */
export function priceOrder(input: PricingInput): Pricing {
  const derived =
    input.source === 'factory'
      ? round2((input.materialCost ?? 0) + (input.operationCost ?? 0))
      : round2((input.minutePrice ?? 0) * (input.minutes ?? 0));
  const computedTotal =
    input.computedTotal !== undefined && input.computedTotal !== null
      ? round2(input.computedTotal)
      : derived;

  let finalTotal: number;
  if (input.finalTotal !== undefined && input.finalTotal !== null) {
    finalTotal = round2(input.finalTotal);
  } else if (input.discountAmount !== undefined && input.discountAmount !== null) {
    finalTotal = round2(computedTotal - input.discountAmount);
  } else if (input.discountPercent !== undefined && input.discountPercent !== null) {
    finalTotal = round2(computedTotal * (1 - input.discountPercent / 100));
  } else {
    finalTotal = computedTotal;
  }
  const { amount, percent } = discountOf(computedTotal, finalTotal);
  return { computedTotal, discountAmount: amount, discountPercent: percent, finalTotal };
}

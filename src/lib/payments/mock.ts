import { randomToken } from '@/lib/crypto';
import { appUrl } from '@/lib/env';
import type { NormalizedEvent, PaymentProviderAdapter } from './provider';

/**
 * Stand-in gateway for AI_MOCK=1 with no keys (spec 13.2). Ids look real
 * enough for the UI; `lib/payments/checkout.ts` completes the purchase
 * immediately by applying the same NormalizedEvents a webhook would.
 */
export const mockAdapter: PaymentProviderAdapter = {
  key: 'MOCK',
  async createCustomer() {
    return { customerId: `mock_cus_${randomToken(8)}` };
  },
  async syncPlanPrice() {
    return { providerPlanId: `mock_plan_${randomToken(8)}` };
  },
  async createSubscription({ notes }) {
    return {
      subscriptionId: `mock_sub_${randomToken(10)}`,
      checkout: { kind: 'redirect', url: `${appUrl()}/checkout/success?session=${notes.checkoutSessionId ?? ''}&simulated=1` },
    };
  },
  async changePlan() {},
  async cancel() {},
  async createOrder({ notes }) {
    return {
      orderId: `mock_order_${randomToken(10)}`,
      checkout: { kind: 'redirect', url: `${appUrl()}/checkout/success?session=${notes.checkoutSessionId ?? ''}&simulated=1` },
    };
  },
  async createPaymentLink() {
    const linkId = `mock_link_${randomToken(10)}`;
    return { linkId, url: `${appUrl()}/checkout/success?link=${linkId}&simulated=1` };
  },
  async refund() {
    return { refundId: `mock_rfnd_${randomToken(10)}` };
  },
  async verifyCheckout() {
    return true;
  },
  async verifyWebhook() {
    // Mock events never arrive over HTTP.
    return false;
  },
  parseWebhook(rawBody) {
    return JSON.parse(rawBody) as NormalizedEvent;
  },
};

export function mockPaymentId(): string {
  return `mock_pay_${randomToken(12)}`;
}

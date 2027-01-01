import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';

// The one place that talks to the stores, through RevenueCat. Buying here changes
// nothing in the app by itself: RevenueCat tells our server, and the server grants access.

export type StoreKeys = { iosApiKey: string | undefined; androidApiKey: string | undefined };
export type PlanId = 'monthly' | 'annual';
export type StorePlan = { id: PlanId; price: string; trialDays: number | null; pkg: unknown };

export const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
export const manageUrl = Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';

let configured = false;
let buyer: string | null = null;

/** Tells the store library who is buying. False when purchases cannot work here (no keys, Expo Go, no account). */
export async function identifyBuyer(keys: StoreKeys, userId: string | null): Promise<boolean> {
  const key = Platform.OS === 'ios' ? keys.iosApiKey : keys.androidApiKey;
  try {
    if (!userId) {
      if (configured && buyer) await Purchases.logOut();
      buyer = null;
      return false;
    }
    if (!key) return false;
    if (!configured) {
      Purchases.configure({ apiKey: key, appUserID: userId });
      configured = true;
    } else if (buyer !== userId) {
      await Purchases.logIn(userId);
    }
    buyer = userId;
    return true;
  } catch {
    return false;
  }
}

const DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** The plans the store offers, with the store's own price text. Null when the store cannot be reached here. */
export async function loadPlans(productIds: { monthly: string; annual: string } | null): Promise<StorePlan[] | null> {
  if (!configured || !buyer || !productIds) return null;
  try {
    const offerings = await Purchases.getOfferings();
    const plans: StorePlan[] = [];
    for (const pkg of offerings.current?.availablePackages ?? []) {
      // Google Play product ids come as "product:base-plan".
      const productId = pkg.product.identifier.split(':')[0];
      const id: PlanId | null = productId === productIds.annual ? 'annual' : productId === productIds.monthly ? 'monthly' : null;
      if (!id || plans.some((p) => p.id === id)) continue;
      const intro = pkg.product.introPrice;
      const trialDays = intro && intro.price === 0 ? intro.periodNumberOfUnits * (DAYS[intro.periodUnit] ?? 0) || null : null;
      plans.push({ id, price: pkg.product.priceString, trialDays, pkg });
    }
    return plans.length ? plans : null;
  } catch {
    return null;
  }
}

export async function buy(plan: StorePlan): Promise<'bought' | 'cancelled' | 'failed'> {
  try {
    await Purchases.purchasePackage(plan.pkg as Parameters<typeof Purchases.purchasePackage>[0]);
    return 'bought';
  } catch (error) {
    return (error as { userCancelled?: boolean } | null)?.userCancelled ? 'cancelled' : 'failed';
  }
}

/** Asks the store for purchases made before, and attaches them to the signed-in reader. */
export async function restore(): Promise<boolean> {
  if (!configured || !buyer) return false;
  try {
    await Purchases.restorePurchases();
    return true;
  } catch {
    return false;
  }
}

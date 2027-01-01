// The web build has no store. Subscribing happens in the phone app.
export type StoreKeys = { iosApiKey: string | undefined; androidApiKey: string | undefined };
export type PlanId = 'monthly' | 'annual';
export type StorePlan = { id: PlanId; price: string; trialDays: number | null; pkg: unknown };

export const storeName = 'the app store';
export const manageUrl = '';
export const identifyBuyer = async (_keys: StoreKeys, _userId: string | null): Promise<boolean> => false;
export const loadPlans = async (_productIds: { monthly: string; annual: string } | null): Promise<StorePlan[] | null> => null;
export const buy = async (_plan: StorePlan): Promise<'bought' | 'cancelled' | 'failed'> => 'failed';
export const restore = async (): Promise<boolean> => false;

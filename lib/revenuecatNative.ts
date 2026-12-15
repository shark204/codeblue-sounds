"use client";

/**
 * Native Capacitor bridge for @revenuecat/purchases-capacitor on Android.
 * Uses window.Capacitor.Plugins.Purchases directly so Next.js web builds
 * require zero extra native npm packages while still launching real
 * Google Play Billing inside the Android Capacitor wrapper.
 */

export const REVENUECAT_ANDROID_API_KEY =
  process.env.NEXT_PUBLIC_REVENUECAT_ANDROID_KEY ||
  "goog_fkJzPYJQmFgnJRMafrKGeyFZSri";

export const REVENUECAT_ENTITLEMENT_ID = "codebluebank_ecg_pro";

interface RcStoreProduct {
  identifier?: string;
  priceString?: string;
  price?: number;
  currencyCode?: string;
}

export interface RcPackage {
  identifier?: string;
  packageType?: string;
  product?: RcStoreProduct;
}

interface RcCustomerInfo {
  entitlements?: {
    active?: Record<string, unknown>;
  };
}

interface RcPurchasesPlugin {
  configure: (opts: { apiKey: string; appUserID?: string }) => Promise<void>;
  logIn: (opts: { appUserID: string }) => Promise<{ customerInfo?: RcCustomerInfo }>;
  getOfferings: () => Promise<{
    current?: {
      availablePackages?: RcPackage[];
      monthly?: RcPackage | null;
      annual?: RcPackage | null;
      lifetime?: RcPackage | null;
    } | null;
  }>;
  purchasePackage: (opts: { aPackage: RcPackage }) => Promise<{ customerInfo?: RcCustomerInfo }>;
  restorePurchases: () => Promise<{ customerInfo?: RcCustomerInfo }>;
  getCustomerInfo: () => Promise<{ customerInfo?: RcCustomerInfo }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      Purchases?: RcPurchasesPlugin;
    };
  };
}

let configured = false;
let lastLoggedUserId: string | null = null;

function getPurchasesPlugin(): RcPurchasesPlugin | null {
  if (typeof window === "undefined") return null;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  if (cap.getPlatform?.() !== "android") return null;
  return cap.Plugins?.Purchases || null;
}

export function isNativeAndroidBillingAvailable(): boolean {
  return Boolean(getPurchasesPlugin());
}

export async function ensureRevenueCatReady(appUserID?: string | null): Promise<RcPurchasesPlugin | null> {
  const plugin = getPurchasesPlugin();
  if (!plugin) return null;

  if (!configured) {
    await plugin.configure({
      apiKey: REVENUECAT_ANDROID_API_KEY,
      ...(appUserID ? { appUserID } : {}),
    });
    configured = true;
    if (appUserID) lastLoggedUserId = appUserID;
  } else if (appUserID && lastLoggedUserId !== appUserID) {
    await plugin.logIn({ appUserID });
    lastLoggedUserId = appUserID;
  }

  return plugin;
}

export type NativePlanId = "monthly" | "yearly" | "lifetime";

function findPackage(
  current:
    | {
        availablePackages?: RcPackage[];
        monthly?: RcPackage | null;
        annual?: RcPackage | null;
        lifetime?: RcPackage | null;
      }
    | null
    | undefined,
  plan: NativePlanId
): RcPackage | null {
  if (!current) return null;
  if (plan === "monthly" && current.monthly) return current.monthly;
  if (plan === "yearly" && current.annual) return current.annual;
  if (plan === "lifetime" && current.lifetime) return current.lifetime;
  const list = current.availablePackages || [];
  return (
    list.find((p) => {
      const id = (p.identifier || "").toLowerCase();
      const prod = (p.product?.identifier || "").toLowerCase();
      const ptype = (p.packageType || "").toLowerCase();
      if (plan === "lifetime") {
        return id.includes("lifetime") || prod.includes("lifetime") || ptype.includes("lifetime");
      }
      return plan === "yearly"
        ? id.includes("annual") || id.includes("year") || prod.includes("year")
        : id.includes("month") || prod.includes("month");
    }) || null
  );
}

export async function fetchNativePlayPrices(appUserID?: string | null): Promise<{
  monthlyPrice: string | null;
  yearlyPrice: string | null;
  lifetimePrice: string | null;
}> {
  try {
    const plugin = await ensureRevenueCatReady(appUserID);
    if (!plugin) return { monthlyPrice: null, yearlyPrice: null, lifetimePrice: null };
    const offerings = await plugin.getOfferings();
    const mPkg = findPackage(offerings?.current, "monthly");
    const yPkg = findPackage(offerings?.current, "yearly");
    const lPkg = findPackage(offerings?.current, "lifetime");
    return {
      monthlyPrice: mPkg?.product?.priceString || null,
      yearlyPrice: yPkg?.product?.priceString || null,
      lifetimePrice: lPkg?.product?.priceString || null,
    };
  } catch {
    return { monthlyPrice: null, yearlyPrice: null, lifetimePrice: null };
  }
}

function hasProEntitlement(info?: RcCustomerInfo): boolean {
  const active = info?.entitlements?.active;
  if (!active) return false;
  return Boolean(active[REVENUECAT_ENTITLEMENT_ID] || Object.keys(active).length > 0);
}

export async function purchaseNativePlayPlan(
  plan: NativePlanId,
  appUserID: string
): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> {
  try {
    const plugin = await ensureRevenueCatReady(appUserID);
    if (!plugin) return { ok: false, error: "Google Play Billing not available." };

    const offerings = await plugin.getOfferings();
    const pkg = findPackage(offerings?.current, plan);
    if (!pkg) {
      return {
        ok: false,
        error: "Package not yet loaded from Google Play. Please try again shortly.",
      };
    }

    const res = await plugin.purchasePackage({ aPackage: pkg });
    if (hasProEntitlement(res?.customerInfo)) {
      return { ok: true };
    }
    const infoRes = await plugin.getCustomerInfo();
    if (hasProEntitlement(infoRes?.customerInfo)) {
      return { ok: true };
    }
    return { ok: false, error: "Purchase completed but Pro entitlement is pending sync." };
  } catch (err: unknown) {
    const e = err as { userCancelled?: boolean; code?: string | number; message?: string };
    if (e?.userCancelled || String(e?.code) === "1" || String(e?.message || "").toLowerCase().includes("cancel")) {
      return { ok: false, cancelled: true };
    }
    return { ok: false, error: e?.message || "Google Play Billing failed." };
  }
}

export async function restoreNativePlayPurchases(
  appUserID: string
): Promise<{ ok: boolean; active: boolean; error?: string }> {
  try {
    const plugin = await ensureRevenueCatReady(appUserID);
    if (!plugin) return { ok: false, active: false, error: "Google Play Billing not available." };
    const res = await plugin.restorePurchases();
    return { ok: true, active: hasProEntitlement(res?.customerInfo) };
  } catch (err: unknown) {
    const e = err as { message?: string };
    return { ok: false, active: false, error: e?.message || "Restore failed." };
  }
}

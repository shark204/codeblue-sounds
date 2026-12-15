"use client";

/**
 * Native Capacitor bridge for @revenuecat/purchases-capacitor on Android.
 * Supports Capacitor 5-9 native bridge shims (window.Capacitor.Plugins,
 * PluginHeaders + nativePromise, and registerPlugin) without bundling
 * native packages in the Next.js web build.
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

interface CapacitorPluginHeader {
  name?: string;
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, unknown>;
  PluginHeaders?: CapacitorPluginHeader[];
  nativePromise?: (pluginName: string, methodName: string, options?: Record<string, unknown>) => Promise<unknown>;
  registerPlugin?: (pluginName: string) => unknown;
}

interface CapacitorWindow extends Window {
  Capacitor?: CapacitorBridge;
}

let configured = false;
let lastLoggedUserId: string | null = null;
let cachedPlugin: RcPurchasesPlugin | null = null;

function createNativePromiseProxy(cap: CapacitorBridge, pluginName: string): RcPurchasesPlugin {
  const call = <T,>(method: string, opts?: Record<string, unknown>): Promise<T> => {
    if (!cap.nativePromise) {
      return Promise.reject(new Error("Capacitor nativePromise unavailable"));
    }
    return cap.nativePromise(pluginName, method, opts || {}) as Promise<T>;
  };
  return {
    configure: (opts) => call<void>("configure", opts as Record<string, unknown>),
    logIn: (opts) => call<{ customerInfo?: RcCustomerInfo }>("logIn", opts as Record<string, unknown>),
    getOfferings: () => call("getOfferings"),
    purchasePackage: (opts) => call<{ customerInfo?: RcCustomerInfo }>("purchasePackage", opts as Record<string, unknown>),
    restorePurchases: () => call<{ customerInfo?: RcCustomerInfo }>("restorePurchases"),
    getCustomerInfo: () => call<{ customerInfo?: RcCustomerInfo }>("getCustomerInfo"),
  };
}

export function isInsideAndroidApp(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (cap?.isNativePlatform?.() && cap.getPlatform?.() === "android") return true;
  if (cap?.getPlatform?.() === "android") return true;
  try {
    if (typeof document !== "undefined" && document.referrer.startsWith("android-app://")) {
      return true;
    }
    if (typeof navigator !== "undefined" && navigator.userAgent.toLowerCase().includes("; wv")) {
      return true;
    }
  } catch {}
  return false;
}

function getPurchasesPlugin(): RcPurchasesPlugin | null {
  if (typeof window === "undefined") return null;
  if (cachedPlugin) return cachedPlugin;

  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap) return null;
  const isAndroid = cap.getPlatform?.() === "android" || cap.isNativePlatform?.();
  if (!isAndroid) return null;

  const plugins = cap.Plugins || {};
  const direct =
    (plugins.Purchases as RcPurchasesPlugin | undefined) ||
    (plugins.PurchasesPlugin as RcPurchasesPlugin | undefined);
  if (direct && typeof direct.configure === "function") {
    cachedPlugin = direct;
    return cachedPlugin;
  }

  for (const key of Object.keys(plugins)) {
    if (key.toLowerCase().includes("purchase")) {
      const candidate = plugins[key] as RcPurchasesPlugin | undefined;
      if (candidate && typeof candidate.configure === "function") {
        cachedPlugin = candidate;
        return cachedPlugin;
      }
    }
  }

  if (typeof cap.nativePromise === "function") {
    const headers = Array.isArray(cap.PluginHeaders) ? cap.PluginHeaders : [];
    const match = headers.find((h) => (h?.name || "").toLowerCase().includes("purchase"));
    if (match?.name) {
      cachedPlugin = createNativePromiseProxy(cap, match.name);
      return cachedPlugin;
    }
  }

  if (typeof cap.registerPlugin === "function") {
    try {
      const reg = cap.registerPlugin("Purchases") as RcPurchasesPlugin | undefined;
      if (reg && typeof reg.configure === "function") {
        cachedPlugin = reg;
        return cachedPlugin;
      }
    } catch {}
  }

  if (typeof cap.nativePromise === "function") {
    cachedPlugin = createNativePromiseProxy(cap, "Purchases");
    return cachedPlugin;
  }

  return null;
}

export function getNativeBillingDiagnostics(): string {
  if (typeof window === "undefined") return "ssr";
  const cap = (window as CapacitorWindow).Capacitor;
  const plat = cap?.getPlatform?.() || "none";
  const nativeFlag = Boolean(cap?.isNativePlatform?.());
  const pluginKeys = Object.keys(cap?.Plugins || {}).join(",") || "none";
  const headerNames = (Array.isArray(cap?.PluginHeaders) ? cap.PluginHeaders : [])
    .map((h) => h?.name)
    .filter(Boolean)
    .join(",") || "none";
  return `cap=${Boolean(cap)} native=${nativeFlag} plat=${plat} plugins=[${pluginKeys}] headers=[${headerNames}]`;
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
    if (!plugin) {
      return {
        ok: false,
        error: `Google Play Billing bridge unavailable (${getNativeBillingDiagnostics()}).`,
      };
    }

    const offerings = await plugin.getOfferings();
    const pkg = findPackage(offerings?.current, plan);
    if (!pkg) {
      return {
        ok: false,
        error: "Package not yet loaded from Google Play. Please verify RevenueCat Offering & Play products.",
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

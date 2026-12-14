import type { HybridDiagnosisResult } from "@/lib/ecgHybridEngine";

export interface EcgHistoryMeasurements {
  hr_bpm: number | null;
  pr_ms: number | null;
  qrs_ms: number | null;
  qt_ms: number | null;
  qtc_ms: number | null;
  axis_deg: number | null;
  st_provenance?: string | null;
  per_lead_st_mm?: Record<string, number> | null;
}

export interface EcgHistoryRecord {
  id: string;
  createdAt: number;
  label: string;
  thumbnailDataUrl: string | null;
  gradcamDataUrl?: string | null;
  finalUrgency: HybridDiagnosisResult["finalUrgency"];
  topFindingCode: string;
  topFindingEn: string;
  topFindingAr: string;
  result: HybridDiagnosisResult;
  measurements: EcgHistoryMeasurements;
}

const DB_NAME = "codeblue_ecg_history_v1";
const STORE_NAME = "scans";
const DB_VERSION = 1;
const MAX_STORED_SCANS = 30;

function openHistoryDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/** Compresses an ECG image dataUrl to a lightweight JPEG thumbnail (<= 480px) for fast local IndexedDB storage. */
export async function createCompressedThumbnail(
  dataUrl: string | null | undefined,
  maxDim = 480,
  quality = 0.72,
): Promise<string | null> {
  if (!dataUrl || typeof window === "undefined" || typeof document === "undefined") return null;
  if (!dataUrl.startsWith("data:image/")) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = Math.min(1, maxDim / Math.max(w, h, 1));
        const cw = Math.max(32, Math.round(w * scale));
        const ch = Math.max(32, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function listEcgScans(): Promise<EcgHistoryRecord[]> {
  const db = await openHistoryDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as EcgHistoryRecord[]) || [];
        rows.sort((a, b) => b.createdAt - a.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveEcgScan(record: EcgHistoryRecord): Promise<void> {
  const db = await openHistoryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  // Prune oldest records above MAX_STORED_SCANS
  const all = await listEcgScans();
  if (all.length > MAX_STORED_SCANS) {
    const toDrop = all.slice(MAX_STORED_SCANS);
    const db2 = await openHistoryDb();
    if (!db2) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db2.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const item of toDrop) store.delete(item.id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function deleteEcgScan(id: string): Promise<void> {
  const db = await openHistoryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearEcgHistory(): Promise<void> {
  const db = await openHistoryDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

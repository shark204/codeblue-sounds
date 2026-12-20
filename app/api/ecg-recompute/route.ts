import { NextRequest, NextResponse } from "next/server";
import { buildServerHybridDiagnosis, parseCardsFromForm } from "@/app/api/ecg-analyze/route";
import type { CardMode } from "@/lib/ecgScopedCards";

export const runtime = "nodejs";

/**
 * Lightweight 5ms single-source-of-truth recomputation when clinical cards are toggled
 * after /api/ecg-analyze already returned. Runs the exact same buildServerHybridDiagnosis
 * with zero AI inference and zero quota consumption so UI badge and server payload never diverge.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON body", error_ar: "بيانات الطلب غير صالحة." },
        { status: 400 }
      );
    }
    const modalData = body?.modalData;
    if (!modalData || typeof modalData !== "object") {
      return NextResponse.json(
        { ok: false, error: "Missing modalData", error_ar: "بيانات التحليل الأولي غير موجودة لإعادة الحساب." },
        { status: 400 }
      );
    }
    const cardMode: CardMode =
      body?.cardMode === "legacy" || req.nextUrl.searchParams.get("cards") === "legacy"
        ? "legacy"
        : "scoped";
    const rawCards =
      typeof body?.cards === "string"
        ? body.cards
        : body?.cards && typeof body.cards === "object"
          ? JSON.stringify(body.cards)
          : null;
    const { cards: cardsParsed, ignored: ignoredCardTokens } = parseCardsFromForm(rawCards);
    const hybrid = buildServerHybridDiagnosis(modalData as Record<string, unknown>, cardsParsed, cardMode);
    return NextResponse.json({
      ok: true,
      card_mode: cardMode,
      cards_received: cardsParsed,
      ignored_card_tokens: ignoredCardTokens,
      hybrid_diagnosis: hybrid,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Recompute error",
        error_ar: "حدث خطأ مؤقت أثناء تحديث التشخيص بالبطاقات السريرية. حاول مرة أخرى.",
      },
      { status: 500 }
    );
  }
}

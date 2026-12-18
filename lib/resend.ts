const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "Code Blue ECG <support@codebluebank.com>";
const SUPPORT_EMAIL = "support@codebluebank.com";
const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || "mohama2468d@gmail.com";
const SITE_URL = "https://ecg.codebluebank.com";

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
}

export interface SendEmailResult {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  error?: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapLayout(titleEn: string, titleAr: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#060913;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#e5e7eb;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#060913;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#0f172a;border:1px solid #1e293b;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:20px 24px;background:linear-gradient(135deg,#0c4a6e,#0f172a);border-bottom:1px solid #1e293b;">
              <div style="font-size:13px;font-weight:700;letter-spacing:0.08em;color:#38bdf8;text-transform:uppercase;">Code Blue Bank · ECG &amp; Sounds</div>
              <h1 style="margin:8px 0 2px;font-size:20px;color:#f8fafc;">${escapeHtml(titleEn)}</h1>
              <div dir="rtl" style="font-size:15px;color:#cbd5e1;">${escapeHtml(titleAr)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:14px;line-height:1.65;color:#e2e8f0;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background:#0b1120;border-top:1px solid #1e293b;font-size:12px;color:#94a3b8;text-align:center;">
              Code Blue Bank · <a href="${SITE_URL}" style="color:#38bdf8;text-decoration:none;">ecg.codebluebank.com</a> · <a href="mailto:${SUPPORT_EMAIL}" style="color:#38bdf8;text-decoration:none;">${SUPPORT_EMAIL}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function formatPlanLabel(plan: "monthly" | "yearly" | "lifetime"): { en: string; ar: string } {
  if (plan === "lifetime") return { en: "Lifetime Pro", ar: "باقة مدى الحياة (Lifetime Pro)" };
  if (plan === "yearly") return { en: "Yearly Pro", ar: "الباقة السنوية (Yearly Pro)" };
  return { en: "Monthly Pro", ar: "الباقة الشهرية (Monthly Pro)" };
}

/**
 * Lightweight zero-dependency Resend REST API helper.
 * Never throws — safe to await inside payment webhooks and account routes.
 */
export async function sendEmail({ to, subject, html, replyTo }: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn(JSON.stringify({ event: "resend_skipped_no_key", subject }));
    return { ok: false, skipped: true, error: "RESEND_API_KEY not configured" };
  }

  const recipients = (Array.isArray(to) ? to : [to])
    .map((addr) => addr.trim())
    .filter(Boolean);
  if (recipients.length === 0) {
    return { ok: false, skipped: true, error: "No recipient email" };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM,
        to: recipients,
        subject,
        html,
        reply_to: replyTo || SUPPORT_EMAIL,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => `HTTP ${res.status}`);
      console.error(JSON.stringify({ event: "resend_error", status: res.status, subject, err: errText.slice(0, 300) }));
      return { ok: false, error: errText };
    }

    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: data.id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    console.error(JSON.stringify({ event: "resend_exception", subject, msg }));
    return { ok: false, error: msg };
  }
}

export async function sendSubscriptionActivatedEmail(opts: {
  to: string;
  plan: "monthly" | "yearly" | "lifetime";
  source: string;
  expiresAt?: string | null;
}): Promise<SendEmailResult> {
  if (!opts.to) return { ok: false, skipped: true };
  const label = formatPlanLabel(opts.plan);
  const expiryText =
    opts.plan === "lifetime" || !opts.expiresAt
      ? "Lifetime access (no expiration)"
      : new Date(opts.expiresAt).toISOString().slice(0, 10);
  const expiryAr =
    opts.plan === "lifetime" || !opts.expiresAt
      ? "تفعيل مدى الحياة (بدون تاريخ انتهاء)"
      : `ساري حتى ${new Date(opts.expiresAt).toISOString().slice(0, 10)}`;

  const html = wrapLayout(
    "Your Code Blue ECG Pro Subscription is Active",
    "تم تفعيل اشتراكك في Code Blue ECG Pro",
    `<p style="margin:0 0 12px;">Your <strong>${escapeHtml(label.en)}</strong> plan is now active via <strong>${escapeHtml(opts.source)}</strong>.</p>
     <div dir="rtl" style="margin:0 0 16px;padding:12px 14px;background:#1e293b;border-radius:10px;color:#f1f5f9;">
       تم تفعيل <strong>${escapeHtml(label.ar)}</strong> بنجاح.<br/>
       <strong>الصلاحية:</strong> ${escapeHtml(expiryAr)}<br/>
       <strong>المزايا:</strong> حتى 20 تحليل ECG بالذكاء الاصطناعي يومياً + مكتبة أصوات القلب والرئة كاملة.
     </div>
     <p style="margin:0 0 18px;font-size:13px;color:#94a3b8;">Validity: ${escapeHtml(expiryText)}</p>
     <a href="${SITE_URL}" style="display:inline-block;padding:11px 20px;background:#0284c7;color:#ffffff;font-weight:600;text-decoration:none;border-radius:8px;">Open Code Blue ECG</a>`
  );

  return sendEmail({
    to: opts.to,
    subject: `Code Blue ECG Pro Activated — ${label.en}`,
    html,
  });
}

export async function sendInstaPaySubmittedEmails(opts: {
  userEmail: string;
  plan: "monthly" | "yearly" | "lifetime";
  amountEgp: number;
  senderHandle?: string | null;
  referenceNote?: string | null;
  requestId?: string | number | null;
}): Promise<void> {
  const label = formatPlanLabel(opts.plan);
  const tasks: Promise<unknown>[] = [];

  if (opts.userEmail) {
    const userHtml = wrapLayout(
      "InstaPay Receipt Received",
      "تم استلام إيصال InstaPay بنجاح",
      `<p style="margin:0 0 12px;">We received your InstaPay payment request for <strong>${escapeHtml(label.en)}</strong> (${opts.amountEgp} EGP).</p>
       <div dir="rtl" style="margin:0 0 16px;padding:12px 14px;background:#1e293b;border-radius:10px;color:#f1f5f9;">
         تم استلام طلب الاشتراك الخاص بك في <strong>${escapeHtml(label.ar)}</strong> بقيمة <strong>${opts.amountEgp} جنيه</strong>، وجاري مراجعته وتفعيله في أسرع وقت. هيوصلك إيميل فور التفعيل.
       </div>`
    );
    tasks.push(
      sendEmail({
        to: opts.userEmail,
        subject: "Code Blue ECG — InstaPay Payment Received",
        html: userHtml,
      })
    );
  }

  const adminHtml = wrapLayout(
    "New InstaPay Payment Request",
    "طلب اشتراك InstaPay جديد للمراجعة",
    `<p style="margin:0 0 12px;">A user submitted a new InstaPay receipt:</p>
     <ul style="margin:0 0 18px;padding-left:18px;color:#f1f5f9;">
       <li><strong>User:</strong> ${escapeHtml(opts.userEmail || "Unknown")}</li>
       <li><strong>Plan:</strong> ${escapeHtml(label.en)} (${opts.amountEgp} EGP)</li>
       <li><strong>Sender Handle:</strong> ${escapeHtml(opts.senderHandle || "—")}</li>
       <li><strong>Reference Note:</strong> ${escapeHtml(opts.referenceNote || "—")}</li>
       <li><strong>Request ID:</strong> ${escapeHtml(String(opts.requestId ?? "—"))}</li>
     </ul>
     <a href="${SITE_URL}/admin" style="display:inline-block;padding:11px 20px;background:#10b981;color:#06281c;font-weight:700;text-decoration:none;border-radius:8px;">Review in Admin Panel</a>`
  );
  tasks.push(
    sendEmail({
      to: ADMIN_EMAIL,
      subject: `[InstaPay] ${opts.amountEgp} EGP (${opts.plan}) — ${opts.userEmail || "New User"}`,
      html: adminHtml,
      replyTo: opts.userEmail || SUPPORT_EMAIL,
    })
  );

  await Promise.allSettled(tasks);
}

export async function sendInstaPayRejectedEmail(opts: {
  to: string;
  plan?: string | null;
  reason?: string | null;
}): Promise<SendEmailResult> {
  if (!opts.to) return { ok: false, skipped: true };
  const reasonText = opts.reason?.trim() || "Could not verify the payment receipt.";
  const html = wrapLayout(
    "InstaPay Verification Update",
    "تحديث بخصوص طلب الدفع عبر InstaPay",
    `<p style="margin:0 0 12px;">We could not approve your recent InstaPay request${opts.plan ? ` (${escapeHtml(opts.plan)})` : ""}.</p>
     <p style="margin:0 0 14px;padding:12px 14px;background:#1e293b;border-radius:10px;color:#fca5a5;"><strong>Reason:</strong> ${escapeHtml(reasonText)}</p>
     <div dir="rtl" style="margin:0 0 14px;color:#cbd5e1;">
       لم نتمكن من تأكيد إيصال التحويل. يرجى الرد على هذا الإيميل أو التواصل معنا على <strong>${SUPPORT_EMAIL}</strong> بصورة واضحة للإيصال لحل المشكلة فوراً.
     </div>`
  );

  return sendEmail({
    to: opts.to,
    subject: "Code Blue ECG — InstaPay Payment Verification Needed",
    html,
  });
}

export async function sendAccountDeletedEmail(opts: { to: string }): Promise<SendEmailResult> {
  if (!opts.to) return { ok: false, skipped: true };
  const html = wrapLayout(
    "Your Account Has Been Deleted",
    "تم حذف حسابك نهائياً",
    `<p style="margin:0 0 12px;">This confirms that your Code Blue ECG account and associated subscription and usage records have been permanently deleted.</p>
     <div dir="rtl" style="margin:0 0 14px;padding:12px 14px;background:#1e293b;border-radius:10px;color:#f1f5f9;">
       نؤكد لك أنه تم حذف حسابك على Code Blue ECG وجميع سجلات الاشتراك والاستخدام المرتبطة به نهائياً بناءً على طلبك.
     </div>
     <p style="margin:0;font-size:13px;color:#94a3b8;">If you did not request this, please contact ${SUPPORT_EMAIL} immediately.</p>`
  );

  return sendEmail({
    to: opts.to,
    subject: "Code Blue ECG — Account Deletion Confirmed",
    html,
  });
}

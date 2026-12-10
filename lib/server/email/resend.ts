/**
 * Resend HTTP API only (no other mail vendors).
 * When RESEND_API_KEY is unset, callers must skip verification and keep the app usable.
 */

export function resendConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY ?? '').trim());
}

export function resendFrom(): string {
  const from = (process.env.RESEND_FROM ?? '').trim();
  return from || 'Haru <onboarding@resend.dev>';
}

let warnedMissingKey = false;

/** Log once per process when verification is disabled due to missing key. */
export function warnIfResendMissing(): void {
  if (resendConfigured() || warnedMissingKey) return;
  warnedMissingKey = true;
  console.warn(
    '[haru-hanjang] RESEND_API_KEY is unset — email verification is skipped until the key is added in App Secrets.',
  );
}

export async function sendResendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  if (!apiKey) {
    warnIfResendMissing();
    return { ok: false, error: 'resend_unconfigured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom(),
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.warn('[haru-hanjang] Resend send failed', res.status, body.slice(0, 200));
      return { ok: false, error: 'resend_failed' };
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, id: data.id };
  } catch (err) {
    console.warn('[haru-hanjang] Resend send error', err);
    return { ok: false, error: 'resend_error' };
  }
}

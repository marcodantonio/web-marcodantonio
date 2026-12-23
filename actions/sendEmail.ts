"use server";

import { headers } from "next/headers";
import { Resend } from "resend";
import type { ErrorCode } from "@/content/i18n";
import { siteProfile } from "@/content/site";
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from "@/lib/security";
import { verifyTurnstile } from "@/lib/turnstile";
import { validateString } from "@/lib/validate";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (sign) => ENTITIES[sign]);

/** Sends the contact form. It returns an error code, and the page shows the text in its language. */
export async function sendEmail(formData: FormData): Promise<{ error?: ErrorCode }> {
  const requestHeaders = await headers();

  if (!isTrustedOrigin(getRequestOrigin(requestHeaders), requestHeaders.get("host"))) {
    return { error: "security" };
  }

  if (!consumeRateLimit(getClientFingerprint(requestHeaders), { limit: 3, windowMs: 15 * 60 * 1000 }).allowed) {
    return { error: "limit" };
  }

  if (!(await verifyTurnstile(formData.get("cf-turnstile-response")))) {
    return { error: "security" };
  }

  const senderEmail = formData.get("senderEmail");
  const message = formData.get("message");

  if (!validateString(senderEmail, 500) || !EMAIL_RE.test(senderEmail) || !validateString(message, 5000)) {
    return { error: "invalid" };
  }

  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: process.env.CONTACT_FROM_EMAIL ?? "Portfolio Contact <onboarding@resend.dev>",
      to: siteProfile.email,
      subject: `New message from ${senderEmail}`,
      replyTo: senderEmail,
      html: `
        <p><strong>From:</strong> ${escapeHtml(senderEmail)}</p>
        <hr />
        <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
      `,
    });

    // The service reports a refused message here. It does not throw.
    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    console.error("sendEmail: delivery failed", error);

    return { error: "failed" };
  }

  return {};
}

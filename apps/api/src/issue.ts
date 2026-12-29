import type { Env } from "./env";
import { records } from "./db";
import { sendLicenseEmail } from "./email";
import { hashKey, keyHint, newId, newKey } from "./keys";

/** Macs per license, as sold on the pricing page. */
export const DEVICE_LIMIT = 2;

/** Issues a license and emails its key, once. Used for purchases (one per
 * payment, safe to call again on a retried webhook) and for keys given away
 * with license:create. Only the key's hash is stored, so the key exists only
 * in this call and the email. Whoever claims the email sets the key it
 * carries; if sending fails, the claim is released (or runs out) and a retry
 * sends a new key, since nobody received the old one. A revoked license's key
 * is never emailed. Throws while another call is sending, so the webhook is
 * retried rather than marked handled. */
export async function issueLicense(
  env: Env,
  args: { email: string; name: string | null; source: "purchase" | "manual"; paymentId: string | null },
) {
  const db = records(env.DB);
  const key = newKey();
  const keyHash = await hashKey(key);
  const license = await db.createLicense({
    id: newId("lic"),
    keyHash,
    keyHint: keyHint(key),
    email: args.email,
    name: args.name,
    source: args.source,
    paymentId: args.paymentId,
    activationsLimit: DEVICE_LIMIT,
  });

  // A refund can arrive before its payment; then the license is revoked here.
  if (args.paymentId) await db.applyRefunds(args.paymentId);

  const claim = await db.claimEmail(license.id, keyHash, keyHint(key));
  // Another delivery is sending it, or died trying: only a retry can tell.
  if (claim === "sending") throw new Error(`the email for ${license.id} is still being sent`);
  if (claim !== "claimed") return { license, key: null, emailed: claim };
  try {
    await sendLicenseEmail(env, args.email, { key, name: args.name, limit: DEVICE_LIMIT });
  } catch (e) {
    // If this fails too, the claim runs out on its own.
    await db.releaseEmail(license.id, keyHash).catch(() => {});
    throw e;
  }
  // The key has reached its owner, so failing here mustn't cause a retry: it
  // would replace a working key.
  await db.emailSent(license.id, keyHash).catch(() => console.error(JSON.stringify({ license_id: license.id, error: "email sent but not recorded" })));
  return { license: { ...license, key_hint: keyHint(key) }, key, emailed: true as const };
}

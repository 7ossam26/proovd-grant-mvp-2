import type { Pool } from "pg";
import type { EmailTransport } from "../notifications/send.js";
import { transaction } from "./kernel.js";
import { email } from "./pages.js";

export interface MailTarget {
  to: string;
  from: string;
  origin: string;
}

// Explicit verification inbox only. Never redirect another customer's message
// into that inbox. Requests to use the Lab, local email bypass or live mode fail.
export function mailTarget(
  to: string,
  from: string | undefined,
  base: string,
  enabled: boolean,
): MailTarget {
  const origin = new URL(base);
  if (
    !enabled ||
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password
  )
    throw Error("Invalid isolated pilot mail configuration");
  return {
    to: email.parse(to),
    from: email.parse(from),
    origin: origin.origin,
  };
}

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export async function deliverPilotMail(
  pool: Pool,
  transport: EmailTransport,
  target: MailTarget,
) {
  const attempted: string[] = [];
  const accepted: string[] = [];
  let failed = 0;
  // A short bounded batch. Classify a crash after acceptance as uncertain:
  // use the identical provider key on retry and never auto-retry outside its
  // retention window. Expired records remain available for manual review.
  for (let i = 0; i < 10; i++) {
    const result = await transaction(pool, async (db) => {
      const item = (
        await db.query<{ id: string; kind: string; body: string }>(
          `select m.id,m.kind,m.body from pilot_outbox m
         where not m.synthetic and m.sent_at is null
         and m.created_at <= now() and m.created_at > now() - interval '23 hours'
         and (m.kind not in ('verification','purchase link','account verification')
           or m.created_at > now() - interval '5 minutes')
         and (lower(m.recipient)=$1 or exists (
           select 1 from "user" u where u.id=m.recipient and u.email_verified and lower(u.email)=$1
         ))
         and not(m.id=any($2::uuid[]))
         order by m.created_at,m.id limit 1 for update of m skip locked`,
          [target.to, attempted],
        )
      ).rows[0];
      if (!item) return false;
      attempted.push(item.id);
      const text = item.body.replace(
        /(^|\s)(\/(?:pilot|draft)\/[^\s]+)/g,
        (_, space, path) => space + target.origin + path,
      );
      try {
        const { providerId } = await transport.send({
          to: target.to,
          from: target.from,
          idempotencyKey: "pilot-v10/" + item.id,
          subject:
            "Proovd · " + item.kind.replace(/[\r\n]/g, " ").slice(0, 100),
          text,
          html: "<p>" + escape(text).replaceAll("\n", "<br>") + "</p>",
        });
        if (!providerId) throw Error("Missing provider receipt");
        accepted.push(providerId);
      } catch {
        failed++;
        return true;
      }
      await db.query(
        "update pilot_outbox set sent_at=now() where id=$1 and sent_at is null",
        [item.id],
      );
      return true;
    });
    if (!result) break;
  }
  // No recipient, raw provider errors, tokens or customer text in job logs.
  if (failed)
    throw Error("Pilot mail requires retry for " + failed + " item(s)");
  return accepted;
}

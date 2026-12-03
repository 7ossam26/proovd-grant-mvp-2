/**
 * The private campaign-specific Creator invitation — Spec §8, §27.2, §3.
 *
 * The same email as the Founder invitation (founder-invitation.tsx): the same
 * subject pattern, the same opening, the same button, help line and reference,
 * in the same centred layout with the same dark-mode button treatment. The one
 * line that differs is the second: a Founder's invite "came out of our call",
 * while a Creator's profile was put together from what they share publicly.
 * Both invite pages open on a filled-in record to correct, so the rest of that
 * line ("most of it is filled in … fix anything we got wrong") is true of both.
 *
 * This file writes the Founder template's values out by hand rather than
 * importing them, so a change to one invitation never silently moves the other.
 *
 * ── What it no longer says ───────────────────────────────────────────────────
 * Like the Founder invitation, the compact copy prints no Admin-written field.
 * `whyRecruited`, `reviewedPresence` and the sender stay in the compose input
 * (the sender is the reply-to), and the §8 sentences below stay exported for the
 * Admin registry, but none of them is rendered. A field the email does not print
 * no longer holds Send shut; the product name and the recipient still do.
 *
 * ── What this email must never ask for (§8) ─────────────────────────────────
 * No bank, tax, password or identity details: not a field, not a link to a form
 * that collects them, not a sentence inviting a reply containing them.
 *
 * ── One primary action (§27.2) ──────────────────────────────────────────────
 * The invitation link. No second button.
 *
 * ── Vocabulary (§3) ─────────────────────────────────────────────────────────
 * `Creator`, never `affiliate`. `Pre-order`, never `reservation`.
 */

import { Body, Head, Html } from '@react-email/components';
import { render } from '@react-email/render';
import type { CSSProperties } from 'react';

/** §8's preparing sentence. Retained for the Admin registry; the compact email does not print it. */
export const PREPARING_NOTICE =
  'This campaign may still be preparing. The Founder may not have finished setting up yet, ' +
  'so after you create your account there may be nothing for you to review for a while. ' +
  'We will email you when the campaign is ready to look at. There is nothing for you to chase.';

/** §8's declining sentence. Retained for the Admin registry; the compact email does not print it. */
export const DECLINE_NOTICE =
  'Creating an account does not commit you to anything. When the campaign is formally ' +
  'open you can accept it, decline it, or propose different terms, and declining does not ' +
  'affect whether we work with you again — not on this campaign and not on any future one.';

/** §8's never-asks sentence. Retained for the Admin registry; the compact email does not print it. */
export const NEVER_ASKS_NOTICE =
  'Proovd will never ask you for your bank details, tax details, password, or identity ' +
  'documents by email. When it is time to set up payouts, you will do that inside your ' +
  'Proovd account, through Stripe.';

/**
 * The second line. The Founder invitation's says "It came out of our call";
 * a Creator has had no call, so theirs names where their profile came from.
 */
export const FILLED_IN_LINE =
  "We put it together from your public profile, so most of it is filled in. " +
  "Read it over, fix anything we got wrong, and it's yours.";

/** Mirrors the Founder template: an empty field must render as visibly empty. */
export const PLACEHOLDER_PATTERN = /[[A-Z][A-Z0-9 _/-]{2,}]/g;

export interface AffiliateInvitationVariables {
  recipientName: string | null;
  /** Kept in the compose input; the compact copy does not print it. */
  founderName: string | null;
  productName: string | null;
  /** Kept in the compose input; the compact copy does not print it. */
  whyRecruited: string | null;
  /** Kept in the compose input; the compact copy does not print it. */
  reviewedPresence: string | null;
  /** Who at Proovd is writing. The reply-to address (§27.2); not printed. */
  senderName: string | null;
  senderEmail: string | null;
  /** The absolute claim URL, carrying the raw token. Never logged (§28.1). */
  claimUrl: string;
  /** The stable reference §27.2 requires. The campaign id. */
  reference: string;
  /** §27.8's published support address. */
  supportEmail: string;
}

type Resolved = { [K in keyof AffiliateInvitationVariables]: string };

const MARKERS: Record<string, string> = {
  recipientName: '[RECIPIENT NAME]',
  founderName: '[FOUNDER NAME]',
  productName: '[PRODUCT NAME]',
  whyRecruited: '[WHY THIS CREATOR WAS RECRUITED]',
  reviewedPresence: '[PUBLIC PRESENCE PROOVD REVIEWED]',
  senderName: '[SENDER NAME]',
  senderEmail: '[SENDER EMAIL]',
};

function resolve(variables: AffiliateInvitationVariables): Resolved {
  const out = {} as Resolved;
  for (const [key, value] of Object.entries(variables)) {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    out[key as keyof AffiliateInvitationVariables] =
      trimmed || MARKERS[key] || `[${key.toUpperCase()}]`;
  }
  return out;
}

/** §27.2: "Specific subject and campaign/product name." The Founder invitation's subject. */
export function affiliateInvitationSubject(variables: AffiliateInvitationVariables): string {
  const productName = variables.productName?.trim() || MARKERS['productName']!;
  return `Your Proovd invitation for ${productName}`;
}

/** The opening line, shared by the HTML and the plain-text part. */
function opening(v: Resolved): string {
  return `${v.recipientName}, your ${v.productName} invite is ready.`;
}

function helpLine(v: Resolved): string {
  return `If you need a new link or a hand with anything, just reply or email ${v.supportEmail}.`;
}

/*
 * Email-client HTML attributes React's types leave out (`align` on a paragraph,
 * `bgcolor` on a cell). Spread so they render exactly as the Founder template's
 * literal attributes do, without a type error.
 */
const legacyCenter = { align: 'center' } as Record<string, string>;
const legacyButtonFill = { bgcolor: '#41ED98' } as Record<string, string>;

function AffiliateInvitationEmail({ v }: { v: Resolved }) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{INVITATION_DARK_MODE_CSS}</style>
      </Head>
      <Body className="proovd-email mail-bg" style={body}>
        <table
          className="mail-bg"
          role="presentation"
          width="100%"
          align="center"
          border={0}
          cellPadding={0}
          cellSpacing={0}
          style={outerTable}
        >
          <tbody>
            <tr>
              <td align="center" style={outerCell}>
                <table
                  role="presentation"
                  width="640"
                  align="center"
                  border={0}
                  cellPadding={0}
                  cellSpacing={0}
                  style={container}
                >
                  <tbody>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          {opening(v)}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          {FILLED_IN_LINE}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <table
                          role="presentation"
                          align="center"
                          border={0}
                          cellPadding={0}
                          cellSpacing={0}
                          style={buttonTable}
                        >
                          <tbody>
                            <tr>
                              <td
                                className="proovd-button-cell"
                                align="center"
                                {...legacyButtonFill}
                                style={buttonCell}
                              >
                                <a className="proovd-button" href={v.claimUrl} style={action}>
                                  <span className="gmail-blend-screen" style={blendScreen}>
                                    <span className="gmail-blend-difference" style={blendDifference}>
                                      <span className="proovd-button-label" style={actionLabel}>
                                        See your invite
                                      </span>
                                    </span>
                                  </span>
                                </a>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          {helpLine(v)}
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCellLast}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          Reference: {v.reference}
                        </p>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </Body>
    </Html>
  );
}

/** The plain-text part, hand-written so the help line and reference sit where §27.2 wants them. */
function plainText(v: Resolved): string {
  return [
    opening(v),
    FILLED_IN_LINE,
    '',
    'See your invite',
    v.claimUrl,
    '',
    helpLine(v),
    '',
    `Reference: ${v.reference}`,
  ].join('\n');
}

export interface RenderedAffiliateInvitation {
  subject: string;
  html: string;
  text: string;
  /** Every bracketed marker still present. Non-empty ⇒ Send is unavailable. */
  unresolved: string[];
}

/**
 * Renders the invitation and reports what is still unresolved.
 *
 * The scan runs over the rendered subject, HTML, and text — not over the input
 * record — because checking the output tests what the Creator would actually
 * receive. A field the compact copy does not print can no longer hold Send shut.
 */
export async function renderAffiliateInvitation(
  variables: AffiliateInvitationVariables,
): Promise<RenderedAffiliateInvitation> {
  const resolved = resolve(variables);
  const subject = affiliateInvitationSubject(variables);
  const html = await render(<AffiliateInvitationEmail v={resolved} />);
  const text = plainText(resolved);

  const found = new Set<string>();
  for (const part of [subject, html, text]) {
    for (const marker of part.matchAll(PLACEHOLDER_PATTERN)) {
      found.add(marker[0]);
    }
  }

  return { subject, html, text, unresolved: [...found].sort() };
}

/*
 * The Founder invitation's layout and values, written out by hand: centred
 * presentation tables (inbox clients drop semantic wrappers but keep table
 * alignment) and Gmail's blend-mode treatment for the dark-mode button.
 */
const body = { margin: 0, padding: 0, backgroundColor: '#FFFFFF' };
const outerTable = {
  width: '100%',
  borderCollapse: 'collapse' as const,
  backgroundColor: '#FFFFFF',
};
const outerCell = { padding: '30px', textAlign: 'center' as const };
const container = {
  width: '100%',
  maxWidth: '640px',
  margin: '0 auto',
  borderCollapse: 'collapse' as const,
};
const copyCell = {
  padding: '0 0 18px',
  textAlign: 'center' as const,
  fontFamily: 'Arial, Helvetica, sans-serif',
  fontSize: '16px',
  lineHeight: '25px',
  color: '#24352A',
};
const copyCellLast = { ...copyCell, paddingBottom: 0 };
const copy = {
  margin: 0,
  textAlign: 'center' as const,
  fontFamily: 'Arial, Helvetica, sans-serif',
  fontSize: '16px',
  lineHeight: '25px',
  color: '#24352A',
};
const buttonTable = { margin: '0 auto', borderCollapse: 'separate' as const };
const buttonCell = {
  backgroundColor: '#41ED98',
  backgroundImage: 'linear-gradient(#41ED98, #41ED98)',
  borderRadius: '3px',
  textAlign: 'center' as const,
  msoPaddingAlt: '14px 26px',
} as CSSProperties;
const action = {
  display: 'inline-block',
  backgroundColor: '#41ED98',
  backgroundImage: 'linear-gradient(#41ED98, #41ED98)',
  color: '#FFFFFF',
  fontFamily: 'Arial, Helvetica, sans-serif',
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: '22px',
  textAlign: 'center' as const,
  textDecoration: 'none',
  borderRadius: '3px',
  padding: '14px 26px',
};
const blendScreen = { display: 'block' };
const blendDifference = { display: 'block' };
const actionLabel = { color: '#FFFFFF' };

const INVITATION_DARK_MODE_CSS = `
  @media (prefers-color-scheme: dark) {
    .mail-bg { background-color: #121813 !important; }
    .mail-copy { color: #E8F0EA !important; }
    .proovd-button-cell, .proovd-button {
      background-color: #41ED98 !important;
      background-image: linear-gradient(#41ED98, #41ED98) !important;
    }
    .proovd-button, .proovd-button-label { color: #FFFFFF !important; }
  }
  [data-ogsc] .mail-bg { background-color: #121813 !important; }
  [data-ogsc] .mail-copy { color: #E8F0EA !important; }
  [data-ogsc] .proovd-button-cell, [data-ogsc] .proovd-button {
    background-color: #41ED98 !important;
    background-image: linear-gradient(#41ED98, #41ED98) !important;
  }
  [data-ogsc] .proovd-button, [data-ogsc] .proovd-button-label { color: #FFFFFF !important; }
  u + .proovd-email .gmail-blend-screen { background: #000; mix-blend-mode: screen; }
  u + .proovd-email .gmail-blend-difference { background: #000; mix-blend-mode: difference; }
`;

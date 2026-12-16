/**
 * The Founder invitation email — Spec §7, §27.2, §3.
 *
 * This is the first thing a real person receives from Proovd, and almost every
 * rule that governs it is a restraint rather than a feature.
 *
 * ── One primary action ──────────────────────────────────────────────────────
 * §27.2 allows at most one, and §7 names it: the secure draft link. There is no
 * second button, no "book a call", no "reply to get started" styled as an
 * action. The reply route is a plain-text address, which is what §27.2 means by
 * a plain-text support route.
 *
 * ── Nothing sensitive is ever requested ─────────────────────────────────────
 * No bank details, no tax details, no password, no identity documents, and no
 * field that looks like any of them. §8 states this for Affiliates and Phase 06
 * applies it everywhere: an email that asks for those things trains people to
 * answer the one that isn't from us.
 *
 * ── Vocabulary (§3) ─────────────────────────────────────────────────────────
 * `Creator`, never `affiliate`. `Pre-order`, never `reservation`. No
 * `pre-build` / `pre-launch` / `tranche` — those never render to a Founder.
 */

import {
  Body,
  Head,
  Html,
} from '@react-email/components';
import { render } from '@react-email/render';
import type { CSSProperties } from 'react';

/** §7's no-guarantee paragraph, retained for the template variants that use it. */
export const NO_GUARANTEE_TEXT =
  'Being invited is not an offer or a guarantee. Proovd cannot promise that any ' +
  'Creator will agree to promote your campaign, that your campaign will be approved, ' +
  'or that it will reach any particular result. Nothing here sets your reward prices ' +
  'or commits a named Creator to your campaign.';

/** §7's process summary. Fixed for the same reason. */
export const PROCESS_SUMMARY: readonly string[] = [
  'You tell us about the product, the problem it solves, and how many views your content gets.',
  'A person at Proovd reviews it with you, and may ask for a short interview.',
  'If it goes ahead, you set up your Stripe account, pay a listing fee, and build the campaign page.',
  'We introduce the campaign to Creators we have recruited for it. They decide for themselves whether to take it on.',
  'Backers save a card during the campaign and are charged later, under a rule shown to them before they commit.',
];

/**
 * A field that was left empty renders as its bracketed marker, and the marker
 * is what the preview gate looks for. §7: "Preview must show final variables
 * and no unresolved placeholder" — so an empty field has to be *visible* as
 * empty rather than collapsing into a sentence that reads fine and says
 * nothing.
 */
export const PLACEHOLDER_PATTERN = /\[[A-Z][A-Z0-9 _/-]{2,}\]/g;

export interface InvitationVariables {
  recipientName: string | null;
  productName: string | null;
  productUrl: string | null;
  whatWeUnderstood: string | null;
  whyInvited: string | null;
  senderName: string | null;
  senderEmail: string | null;
  expectedSetupTime: string | null;
  /** The absolute draft URL, carrying the raw token. Never logged (§28.1). */
  draftUrl: string;
  /** The stable reference §27.2 requires. The campaign id. */
  reference: string;
  /** §27.8's published support address. */
  supportEmail: string;
  /** Absolute, deployment-specific URL of the email-safe Proovd wordmark. */
  logoUrl: string;
}

type Resolved = {
  [K in keyof InvitationVariables]: string;
};

const MARKERS: Record<string, string> = {
  recipientName: '[RECIPIENT NAME]',
  productName: '[PRODUCT NAME]',
  whatWeUnderstood: '[WHAT PROOVD UNDERSTOOD]',
  whyInvited: '[WHY THIS FOUNDER WAS INVITED]',
  senderName: '[SENDER NAME]',
  senderEmail: '[SENDER EMAIL]',
  expectedSetupTime: '[EXPECTED SETUP TIME]',
};

/**
 * The one variable the message can do without, and why it is the only one.
 *
 * Every other variable here is a sentence the invitation is built out of — a
 * blank one leaves a hole a Founder would read, so it resolves to a marker and
 * the §7 preview gate refuses the send. The product URL is not a sentence: it
 * is a quiet supporting line under what Proovd understood, and the message
 * reads correctly without it.
 *
 * It is optional because a great many invitable Founders genuinely have no URL
 * — an Idea Campaign exists precisely for a product that is not built yet — and
 * a required box with nothing true to put in it is a box an Admin types
 * something into to get past the form. That is §5.3's reasoning, already
 * recorded for `campaign_fit`: an honestly incomplete record beats a
 * placeholder somebody invented. Until 2026-08-20 a blank URL resolved to
 * `[PRODUCT URL]`, which meant Send was refused for every Founder without a
 * website — and `Website` is not on the compose page's checklist, so the
 * button enabled and the refusal only arrived from the server.
 *
 * Adding anything to this set weakens the preview gate. Nothing belongs here
 * that a Founder would notice the absence of.
 */
const OPTIONAL_VARIABLES: ReadonlySet<string> = new Set(['productUrl']);

function resolve(variables: InvitationVariables): Resolved {
  const out = {} as Resolved;
  for (const [key, value] of Object.entries(variables)) {
    const trimmed = typeof value === 'string' ? value.trim() : '';
    out[key as keyof InvitationVariables] = trimmed
      ? trimmed
      : OPTIONAL_VARIABLES.has(key)
        ? ''
        : (MARKERS[key] ?? `[${key.toUpperCase()}]`);
  }
  return out;
}

/**
 * §27.2: "Specific subject and campaign/product name." A subject that says
 * "An invitation from Proovd" is the kind a Founder deletes unread and support
 * later cannot find.
 */
export function invitationSubject(variables: InvitationVariables): string {
  const productName = variables.productName?.trim() || MARKERS['productName']!;
  return `Your Proovd invitation for ${productName}`;
}

/*
 * Email-client HTML attributes React's types leave out (`align` on a paragraph,
 * `bgcolor` on a cell). Spread so they render exactly as literal attributes do,
 * without a type error — the same pair the Affiliate template uses.
 */
const legacyCenter = { align: 'center' } as Record<string, string>;
const legacyButtonFill = { bgcolor: '#41ED98' } as Record<string, string>;

function InvitationEmail({ v }: { v: Resolved }) {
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
          cellPadding="0"
          cellSpacing="0"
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
                  cellPadding="0"
                  cellSpacing="0"
                  style={container}
                >
                  <tbody>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          {v.recipientName}, your {v.productName} invite is ready.
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <p className="mail-copy" {...legacyCenter} style={copy}>
                          It came out of our call, so most of it is filled in. Read it over,
                          fix anything we got wrong, and it's yours.
                        </p>
                      </td>
                    </tr>
                    <tr>
                      <td className="mail-copy" align="center" style={copyCell}>
                        <table
                          role="presentation"
                          align="center"
                          border={0}
                          cellPadding="0"
                          cellSpacing="0"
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
                                <a className="proovd-button" href={v.draftUrl} style={action}>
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
                          If you need a new link or a hand with anything, just reply or email{' '}
                          {v.supportEmail}.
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

/** The plain-text part. Hand-written so the support route and reference are
 *  exactly where §27.2 says they must be, rather than wherever a converter
 *  happened to put them. */
function plainText(v: Resolved): string {
  return [
    `${v.recipientName}, your ${v.productName} invite is ready.`,
    "It came out of our call, so most of it is filled in. Read it over, fix anything we got wrong, and it's yours.",
    '',
    'See your invite',
    v.draftUrl,
    '',
    `If you need a new link or a hand with anything, just reply or email ${v.supportEmail}.`,
    '',
    `Reference: ${v.reference}`,
  ].join('\n');
}

export interface RenderedInvitation {
  subject: string;
  html: string;
  text: string;
  /** Every bracketed marker still present. Non-empty ⇒ Send is unavailable. */
  unresolved: string[];
}

/**
 * Renders the invitation and reports what is still unresolved.
 *
 * The scan runs over the *rendered* subject, body, and text rather than over
 * the input record. Checking the inputs would test the caller's list of
 * required fields; checking the output tests what the Founder would actually
 * receive, which is what §7's preview gate is about.
 */
export async function renderFounderInvitation(
  variables: InvitationVariables,
): Promise<RenderedInvitation> {
  const resolved = resolve(variables);
  const subject = invitationSubject(variables);
  const html = await render(<InvitationEmail v={resolved} />);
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
 * Keep the layout deliberately simple and centered with presentation tables:
 * inbox clients can drop semantic wrappers like <main>, while table alignment
 * and explicit paragraph alignment survive. Dark-mode button protection is
 * scoped to this invitation and uses Gmail's documented blend-mode treatment.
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

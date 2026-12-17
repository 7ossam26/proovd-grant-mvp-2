import { Navigate, Outlet, useParams, type RouteObject } from 'react-router';
import { Fragment, lazy, Suspense, type ReactNode } from 'react';
import { POLICY_DOCUMENTS, founderDashboardPath, founderFlowPath } from '@proovd/shared';
import { MotionProvider } from './motion/MotionProvider.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { LinkUnavailable } from './surfaces/LinkUnavailable.js';
import { PublicLayout } from './features/public/PublicLayout.js';
import { About } from './features/public/About.js';
import { HowPaymentsWork } from './features/public/HowPaymentsWork.js';
import { Safety } from './features/public/Safety.js';
import { SupportPage } from './features/public/SupportPage.js';
import { PolicyPage } from './features/public/PolicyPage.js';
import { NotFoundSurface, PageLoading } from './features/public/states.js';
import { LiveCampaignPage } from './features/public/campaign/LiveCampaignPage.js';
import { AdminLayout } from './features/admin/AdminLayout.js';
import { AdminSignIn } from './features/admin/AdminSignIn.js';
import { SectionPlaceholder, AdminAddressRetired } from './features/admin/SectionPlaceholder.js';
import { FoundersPanel } from './features/admin/founders/FoundersPanel.js';
import { AffiliatesPanel } from './features/admin/affiliates/AffiliatesPanel.js';
import { SettingsPanel } from './features/admin/settings/SettingsPanel.js';
import { RequireRole, RedirectIfAuthenticated } from './lib/routeGuards.js';
import { roleHome } from './lib/session.js';
import { CampaignBuild } from './surfaces/founder/CampaignBuild.js';
import { CampaignPreview } from './surfaces/founder/CampaignPreview.js';
import { FounderHome, FounderHomePractice } from './surfaces/founder/FounderHome.js';
import { FounderCampaignPage } from './surfaces/founder/FounderCampaignPage.js';
import { BackersPage } from './surfaces/founder/BackersPage.js';
import { SettingsPage } from './surfaces/founder/SettingsPage.js';
import { FounderCampaigns } from './surfaces/founder/FounderCampaigns.js';
import { SignIn, ResetPassword } from './surfaces/auth/SignIn.js';
import { AuthLayout } from './surfaces/auth/AuthLayout.js';
import {
  CreatorNotificationSettings,
} from './surfaces/notifications/NotificationSettings.js';
import { StripeReturn } from './surfaces/payouts/StripeReturn.js';
import { IntroStep as CreatorIntroStep } from './surfaces/creator-invite/IntroStep.js';
import { ProfileStep as CreatorProfileStep } from './surfaces/creator-invite/ProfileStep.js';
import { EmailStep as CreatorEmailStep } from './surfaces/creator-invite/EmailStep.js';
import { CodeStep as CreatorCodeStep } from './surfaces/creator-invite/CodeStep.js';
import { PasswordStep as CreatorPasswordStep } from './surfaces/creator-invite/PasswordStep.js';
import { MatchStep as CreatorMatchStep } from './surfaces/creator-invite/MatchStep.js';
import { PitchStep as CreatorPitchStep } from './surfaces/creator-invite/PitchStep.js';
import { PitchApplication as CreatorPitchApplication } from './surfaces/creator-invite/PitchApplication.js';
import { CreatorHomeStep } from './surfaces/creator-invite/CreatorHome.js';
import { CreatorHome } from './surfaces/creator-app/CreatorHome.js';
import { CreatorWork } from './surfaces/creator-app/CreatorWork.js';
import { CreatorEarnings } from './surfaces/creator-app/CreatorEarnings.js';
import { CreatorResources } from './surfaces/creator-app/CreatorResources.js';
import { CreatorSettings } from './surfaces/creator-app/CreatorSettings.js';
import { CreatorAppShell } from './surfaces/creator-app/CreatorAppShell.js';
import { CreatorCampaignKit } from './surfaces/creator/CreatorCampaigns.js';
import { CreatorPitches } from './surfaces/creator-app/CreatorPitches.js';
import { CreatorPitch } from './surfaces/creator-app/CreatorPitch.js';
import { CreatorCampaignClose } from './surfaces/creator/CreatorCampaignClose.js';
import { InviteClaim } from './surfaces/founder-flow/InviteClaim.js';
import {
  ProblemConfirm,
  SolutionConfirm,
} from './surfaces/founder-flow/ConfirmAnswer.js';
import { ReachStep } from './surfaces/founder-flow/ReachStep.js';
import { CampaignTypeStep } from './surfaces/founder-flow/CampaignTypeStep.js';
import { BackerPage } from './features/public/backer/BackerPage.js';
import {
  FollowConfirmPage,
  FollowStopPage,
} from './features/public/campaign/FollowAction.js';
import { EmailStep } from './surfaces/founder-flow/EmailStep.js';
import { CodeStep } from './surfaces/founder-flow/CodeStep.js';
import { DraftPasswordStep } from './surfaces/founder-flow/DraftPasswordStep.js';
import { PositioningStep } from './surfaces/founder-flow/PositioningStep.js';
import { VisualsStep } from './surfaces/founder-flow/VisualsStep.js';
import { BrandingStep } from './surfaces/founder-flow/BrandingStep.js';
import { ColorStep } from './surfaces/founder-flow/ColorStep.js';
import { InterviewStep } from './surfaces/founder-flow/InterviewStep.js';
import { StoryStep } from './surfaces/founder-flow/StoryStep.js';
import { SocialsStep } from './surfaces/founder-flow/SocialsStep.js';
import { DetailsStep } from './surfaces/founder-flow/DetailsStep.js';
import { MatchStep } from './surfaces/founder-flow/MatchStep.js';
import { FeeStep } from './surfaces/founder-flow/FeeStep.js';
import { VoiceStep } from './surfaces/founder-flow/VoiceStep.js';
import { CreatorPaymentStep } from './surfaces/founder-flow/CreatorPaymentStep.js';
import { ApplicationReviewStep } from './surfaces/founder-flow/ApplicationReviewStep.js';
import { ThresholdStep } from './surfaces/founder-flow/ThresholdStep.js';
import { FaqsStep } from './surfaces/founder-flow/FaqsStep.js';
import { ProfilePictureStep } from './surfaces/founder-flow/ProfilePictureStep.js';
import { CommunityStep } from './surfaces/founder-flow/CommunityStep.js';
import { CampaignRevealStep } from './surfaces/founder-flow/CampaignRevealStep.js';
import { CampaignReadyStep } from './surfaces/founder-flow/CampaignReadyStep.js';
import { CreatorMatchesStep } from './surfaces/founder-flow/CreatorMatchesStep.js';
import { RewardsStep } from './surfaces/founder-flow/RewardsStep.js';
import { AffiliatesParadeStep } from './surfaces/founder-flow/AffiliatesParadeStep.js';

/**
 * `/draft/:token/vetting` — retired by Founder Flow v2 Session C.
 *
 * Positioning became its own page and took the submission with it. This is a
 * redirect rather than a deleted route because the address shipped in Phase
 * 07 and a Founder may have it bookmarked; landing them on the answer they
 * were part-way through is the DNA §5.12 answer.
 */
function DraftVettingRedirect() {
  const { token = '' } = useParams();
  return <Navigate to={founderFlowPath('positioning', token)} replace />;
}
/**
 * The old token-addressed possible-creators result. It pointed at the claim
 * until 2026-08-20, when that result pair was removed from the token flow; a
 * bookmarked address now lands on Positioning, the last page of the token.
 * The later campaign-addressed Match screen is a separate route.
 */
function DraftResultRedirect() {
  const { token = '' } = useParams();
  return <Navigate to={founderFlowPath('positioning', token)} replace />;
}

/**
 * Raw-token routes can be reused by React Router when only `:token` changes.
 * Keying the protected surface by that value prevents a previously authorised
 * draft from remaining rendered while the replacement token is being checked.
 * Each surface's existing loading/error branch then decides before its content
 * is mounted, and an invalid reference renders only LinkUnavailable.
 */
function FounderDraftRoute({ children }: { children: ReactNode }) {
  const { token = '' } = useParams();
  return <Fragment key={token}>{children}</Fragment>;
}

/**
 * The retired campaign workspace (Session E, 2026-08-19).
 *
 * Phase 09a's workspace lost its five §12 steps to Session D and its payout and
 * listing-fee panels to Session E. The address survives its component because
 * things this session does not own point at it — §27.3/§27.4 campaign emails
 * sent since Phase 12, Appendix C's §34 walkthrough steps, and whatever a
 * Founder bookmarked — and the listing fee is what they were coming for.
 */
function WorkspaceRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={founderFlowPath('fee', campaignId)} replace />;
}

/** The supplied dashboard owns its password-first onboarding flow. */
function FounderSetupTailRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={`${founderDashboardPath(campaignId)}?entry=complete`} replace />;
}

/** Retired payout and review URLs continue to the remaining setup handoff. */
function RetiredFounderSetupRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={founderFlowPath('live', campaignId)} replace />;
}

/**
 * The retired roster and Creator-readiness addresses (Founder Dashboard Session
 * C, 2026-08-19). Chapter 1 absorbed both, so a §27 email or a bookmark minted
 * before the rebuild lands on the chapter that now holds its content.
 */
function ChooseChapterRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={founderDashboardPath(campaignId, 'choose')} replace />;
}

/**
 * `/updates` retired into Chapter 2 (Founder Dashboard Session D, 2026-08-19).
 *
 * Two Founder surfaces over one live campaign would be two places to post the
 * same update — the reasoning that retired `/roster` into Chapter 1, `/vetting`
 * in the flow's Session C, and `/workspace` in its Session E. The address
 * survives its component because §27's campaign emails point at it.
 */
function LiveChapterRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={founderDashboardPath(campaignId, 'live')} replace />;
}

/**
 * `/results` and `/fulfillment` retired into Chapter 3 (Founder Dashboard
 * Session E, 2026-08-19).
 *
 * Two Founder surfaces over one campaign's money would be two places to read
 * an amount, which is the thing §33.8.13 exists to prevent. Both addresses
 * survive their components because §27's close and Day-14 emails point at
 * them, and because Appendix C's §34 walk steps name them.
 */
function PaidChapterRedirect() {
  const { campaignId = '' } = useParams();
  return <Navigate to={founderDashboardPath(campaignId, 'payouts')} replace />;
}

/**
 * The route table. Phase 05 fills it with §18's public inventory — all
 * fourteen — plus the catch-all.
 *
 * The route shape for approved live campaigns (`/campaign/:slug`) arrives in
 * Phase 14. Adding it now would turn every mistyped campaign address into a
 * blank page instead of the §30-compliant not-found surface.
 *
 * Kept separate from `router.tsx` so the acceptance suite can mount the real
 * table in a memory router. A test that walks a hand-written copy of the routes
 * proves nothing about the ones that ship.
 *
 * React Router v7 data mode — loaders/actions added per phase.
 */

function Root() {
  return (
    <MotionProvider>
      {/*
        The boundary sits INSIDE MotionProvider, not outside it. A throw from a
        surface must not take the motion runtime's context down with it — and
        more practically, the provider's own fail-loud notice has to survive a
        crash, since "motion did not load" is frequently the reason for one.
      */}
      <ErrorBoundary>
        <Outlet />
      </ErrorBoundary>
    </MotionProvider>
  );
}

// The gallery is a dev-only surface (Phase 02 §8). The dynamic import lives in a
// branch that Vite eliminates in the production build, so its code never ships.
const Gallery = import.meta.env.DEV ? lazy(() => import('./gallery/Gallery.js')) : null;

/** The eight §31.4 policy routes, generated from the one register. */
const policyRoutes: RouteObject[] = POLICY_DOCUMENTS.map((document) => ({
  path: document.route.slice(1),
  element: <PolicyPage document={document} />,
}));

import { pilotRedirect } from './pilot/redirect.js';
const Pilot = lazy(() => import('./pilot/Pilot.js'));
const rootChildren: RouteObject[] = [
  ...['draft/:token/pilot/*','pilot/:role/:id/*'].map(path => ({
    path, element: <Suspense fallback={<PageLoading />}><Pilot /></Suspense>,
  })),
  // The root address has no page of its own: `app.proovd.co` opens on the
  // sign-in form. Somebody already signed in passes straight through it to
  // their own home (`RedirectIfAuthenticated` on `/signin`), so the wordmark
  // links that point at `/` still land everyone somewhere sensible.
  { index: true, element: <Navigate to="/signin" replace /> },
  {
    // Pathless layout: header, main, footer, and the staffed-hours chat gate
    // wrap every browsable public route. The exception catch-all below owns a
    // smaller recovery shell.
    element: <PublicLayout />,
    children: [
      { path: 'about', element: <About /> },
      { path: 'how-payments-work', element: <HowPaymentsWork /> },
      { path: 'safety', element: <Safety /> },
      /*
        §27.1, §27.8 — Founder Dashboard Session B (B5). `/support` was the
        `getHelp` target in every Founder Flow step, in `ErrorBoundary`, in
        §20's Act ranks and in the founder-home 404 body, and it 404ed: the
        only `support` path in this file was inside the `admin` group below,
        which makes it `/admin/support`.

        Outside every guard, because the pages that link to it include the
        draft-token flow (no session until §10's claim) and a global error
        boundary that can catch anything. Sending somebody whose page just
        broke to a sign-in form is not a support path.

        Since 2026-11-30 it is drawn as the 404 page is (the owner: "I want the
        help page to look like the 404 page"), so it lives beside it below,
        outside this layout's header and footer.
      */
      ...policyRoutes,
    ],
  },
  {
    // Phase 14b (§18, §33.6). Approved live campaigns, by id. A `/c/:code`
    // tracking-link click redirects here after setting the attribution cookie.
    //
    // Outside `PublicLayout` since 2026-11-20: a live campaign is the designed
    // campaign page filling the window, with no site header or footer round
    // it. `LiveCampaignPage` puts the public shell back itself for the two
    // things that still belong in it, an ended campaign and an unknown address.
    path: 'campaign/:campaignId',

    element: <LiveCampaignPage />,
  },
  {
    // §5.1, §5.2, §5.3, §5.5. The one sign-in address, and the reset that
    // §5.5 grants all three account roles. Their own shell rather than the
    // public site's: `app.proovd.co/` opens on this form, so it carries only
    // the Proovd logo and Help — no site navigation, no footer. They are
    // deliberately NOT in §18's route inventory; see `ACCOUNT_ROUTES` in
    // `features/public/site.ts`.
    element: <AuthLayout />,
    children: [
      // Already-signed-in visitors never see this form: `RedirectIfAuthenticated`
      // sends them to their own home (or to `?next=` when it is a same-site
      // path). Asking somebody to re-enter a password they have already proved
      // is a question with no consequence, and it teaches people to type
      // credentials at any form that asks.
      {
        path: 'signin',
        element: (
          <RedirectIfAuthenticated quietWhileChecking>
            <SignIn />
          </RedirectIfAuthenticated>
        ),
      },
      // `/reset-password` is deliberately NOT wrapped. Somebody who is signed
      // in on one device and has forgotten the password on another still needs
      // this page, and the token in the emailed link is what authorises the
      // change — not the session.
      { path: 'reset-password', element: <ResetPassword /> },
    ],
  },
  {
    // §5.1. The Admin door, and the reason it has its own address.
    //
    // It used to be the signed-out branch INSIDE `AdminLayout`, which rendered
    // the Admin wordmark, the section tabs, the Explore control, and the
    // environment chip to anybody who typed `/admin`. Nothing secret leaked —
    // every request behind that chrome 401s — but an operations shell shown to
    // a stranger tells them what exists, and the URL claimed to be the panel
    // while what was on screen was a login form.
    //
    // Outside the `admin` route below, so it is impossible for the protected
    // layout to wrap it. That structural separation is the fix; a conditional
    // inside one component is what created the bug.
    path: 'admin/signin',
    element: (
      <RedirectIfAuthenticated
        quietWhileChecking
        // An authenticated non-Admin goes to their OWN home, never to `next` —
        // `next` points into `/admin`, and bouncing them there just produces a
        // refusal one navigation later.
        destinationFor={(role, next) =>
          role === 'admin' ? (next ?? '/admin/founders') : roleHome[role]
        }
      >
        <AdminSignIn />
      </RedirectIfAuthenticated>
    ),
  },
  {
    // Retired by owner direction. Old editor bookmarks return to the directory.
    path: 'admin/founders/emails',
    element: <Navigate to="/admin/founders" replace />,
  },
  {
    /*
      The Founders panel — built to `ProovdAdminFounder.html`, 2026-08-22.

      OUTSIDE `AdminLayout`, and that is the whole reason it can be the
      reference verbatim. The reference authors its own `main.admin-shell` with
      its own `header.topbar` and `.wordmark`; nesting it inside `AdminLayout`
      would put two topbars on screen and let the two stylesheets fight over
      `.topbar`, `.wordmark` and `.primary` — ten class names collide, and the
      reference additionally carries seven `:root` token blocks.

      Rendering it as the whole page means nothing is on screen to collide
      with, so `admin-founders.css` loads byte-for-byte as authored, scoped to
      nothing and modified nowhere. It is attached on mount and removed on
      unmount, so its tokens govern this panel and stop governing when you
      leave it.

      Same guard as the rest of `/admin`: `RequireRole` decides what renders,
      and `requireAdmin` on the server decides what is allowed, per request.
    */
    path: 'admin/founders/:prospectId?',
    element: (
      <RequireRole allow={['admin']} signInPath="/admin/signin">
        <FoundersPanel />
      </RequireRole>
    ),
  },
  {
    /*
      The Affiliates panel (2026-11-16) — the second tab, in the Founders
      panel's own frame and stylesheet, and outside `AdminLayout` for the same
      reason. The list is `/admin/creators` and one affiliate is
      `/admin/creators/<id>`; the address keeps the word the backend's links
      and the Tasks register already use. A deeper address under it still
      resolves through the `creators/*` child below, which sends it here.
    */
    path: 'admin/creators/:prospectId?',
    element: (
      <RequireRole allow={['admin']} signInPath="/admin/signin">
        <AffiliatesPanel />
      </RequireRole>
    ),
  },
  {
    // Admin's Settings tab (2026-11-30): the keys for the services Proovd runs on, today the Apify token, in the same
    // frame as Founders and Affiliates.
    path: 'admin/settings',
    element: (
      <RequireRole allow={['admin']} signInPath="/admin/signin">
        <SettingsPanel />
      </RequireRole>
    ),
  },
  {
    // Phase 06 (§6, §26). The Admin panel stands outside the public shell: it
    // is the only dashboard-density surface in the MVP (§26), and sharing the
    // site header, footer sitemap, and live-chat gate is how that density
    // leaks into a Founder surface.
    //
    // `RequireRole` decides BEFORE `AdminLayout` renders, so no Admin chrome
    // reaches a visitor who is not a signed-in Admin — an anonymous one is sent
    // to `/admin/signin` carrying where they were going, and an authenticated
    // Founder or Creator is told plainly that this area is not theirs rather
    // than being shown a sign-in form for an identity they have already proved.
    //
    // None of this is the security boundary: `/api/admin/*` is decided by
    // `requireAdmin` on the server for every request, and stays decided there
    // if this guard is bypassed. What it removes is the protected-shell flash.
    path: 'admin',
    element: (
      <RequireRole allow={['admin']} signInPath="/admin/signin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      { index: true, element: <Navigate to="/admin/founders" replace /> },
      /*
        The five sections, every one a placeholder (2026-08-21).

        The panel is being rebuilt one section at a time, so its screens were
        removed and its nav was not. Each address below still resolves and
        still renders a heading and a state — §33.11 sweeps all five, and a
        route that resolved to nothing would fail that sweep on a missing
        heading rather than on anything real (§1.4).

        Today, Money & Fulfillment and Live mode left the nav by product
        direction. Their BACKENDS are untouched and still mounted, and their
        addresses now render `AdminAddressRetired` through the catch-all below
        rather than a blank shell.

        `Affiliates` keeps the `/admin/creators` PATH: five backend files
        compose links to it and their tests assert those strings, so the label
        is what changed and the address is what the product already points at.

        Each path is a splat (`section/*`) so a deep link still lands on its
        section rather than a blank page. The Tasks panel mints references
        like `/admin/creators/<id>?tab=...`, and §27's internal notices link to
        the same shapes; those addresses outlived their screens, and answering
        them with the section being rebuilt is truthful where nothing is not.

        The server is untouched. Every `/api/admin/*` router is still mounted
        and still tested, so a rebuilt section has its data on day one.
      */
      /* Affiliates is built (2026-11-16) and routed above this group. Only an
         address deeper than `/admin/creators/<id>` reaches here, and it goes
         to the list rather than to a placeholder for a section that exists. */
      { path: 'creators/*', element: <Navigate to="/admin/creators" replace /> },
      {
        path: 'backers/*',
        element: <SectionPlaceholder name="Backers" did="list every pre-order beside the person who placed it" />,
      },
      {
        path: 'campaigns/*',
        element: <SectionPlaceholder name="Campaigns" did="summarise every campaign and link into the workspace that owned each decision" />,
      },
      {
        path: 'support/*',
        element: <SectionPlaceholder name="Support" did="run the support queue with its response promise, evidence and handoff notes" />,
      },
      /* Any other Admin address — including the three retired sections — keeps
         the shell and says so, rather than rendering an empty `Outlet`. */
      { path: '*', element: <AdminAddressRetired /> },
    ],
  },
  {
    /*
      Founder Flow v2, Session B (2026-08-18) — the first four full-bleed
      pages, each its own top-level route.

      Outside the public shell, because its header offers a nav bar of things to
      probe and these pages are reached by a personal link rather than by
      browsing. Outside the Admin shell for the opposite reason: §26 licenses
      dashboard density in Admin and nowhere else. And outside every guard,
      because a draft token is not a session.

      One address per page, and `FOUNDER_FLOW_PAGES` is the one list of them —
      the help drawer and §33.11's flow register both read it, so a page cannot
      exist in the router and be missing from either. DNA §5.12 wants position
      to survive interruption, and one route per screen preserves the position a
      single stateful page would destroy on reload.

      `draft/:token` is the address in the invitation email and does not move.
    */
    path: 'draft/:token',
    element: <FounderDraftRoute><InviteClaim /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/problem',
    element: <FounderDraftRoute><ProblemConfirm /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/solution',
    element: <FounderDraftRoute><SolutionConfirm /></FounderDraftRoute>,
  },
  {
    /*
      The reach orbit (2026-08-20). Between the solution and the campaign
      path, which is where the reference's own screen order puts it.
    */
    path: 'draft/:token/reach',
    element: <FounderDraftRoute><ReachStep /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/campaign-type',
    element: <FounderDraftRoute><CampaignTypeStep /></FounderDraftRoute>,
  },
  {
    /*
      Session C (2026-08-18) — the rest of the draft token. The address, the
      six-digit code, §9's third answer, and §10's relevance signal, which is
      the last screen before the claim.
    */
    path: 'draft/:token/email',
    element: <FounderDraftRoute><EmailStep /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/code',
    element: <FounderDraftRoute><CodeStep /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/password',
    element: <FounderDraftRoute><DraftPasswordStep /></FounderDraftRoute>,
  },
  {
    // Retired confirmation URLs continue at the next active step.
    path: 'draft/:token/confirm-problem',
    element: <FounderDraftRoute><DraftVettingRedirect /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/confirm-solution',
    element: <FounderDraftRoute><DraftVettingRedirect /></FounderDraftRoute>,
  },
  {
    path: 'draft/:token/positioning',
    element: <FounderDraftRoute><PositioningStep /></FounderDraftRoute>,
  },
  {
    // Phase 15 (§19, §20). The Backer's long-lived campaign-scoped magic-link
    // page: their transactions, the not-charged fact, and cancel-before-close.
    // Outside PublicLayout for the same reason the draft link is — it is reached
    // by an account-less Backer through a token, not a navigable site path.
    path: 'backer/:token',
    element: <BackerPage />,
  },
  {
    /*
      The campaign follow's confirm and unfollow pages (campaign-page-v2
      Session C — a recorded §1 rule 6 deviation). Outside PublicLayout for the
      same reason the draft and Backer links are: reached by an account-less
      person through a token, not by navigating the site — so they are
      deliberately NOT in `site.ts`'s route inventory and no footer links them.

      They are pages rather than one-click links because a link that acts on
      being FETCHED records the answers email scanners give: a GET confirm
      would let a scanner complete the double opt-in, and a GET unfollow would
      unsubscribe somebody who never clicked.
    */
    path: 'follow/confirm/:token',
    element: <FollowConfirmPage />,
  },
  {
    path: 'follow/stop/:token',
    element: <FollowStopPage />,
  },
  {
    /*
      Retired by Session C (2026-08-18). It was the interim surface that asked
      §9's third answer and submitted; Positioning is now its own page and the
      submission goes with it. A bookmark from before the rebuild lands there
      rather than on nothing — the address shipped from Phase 07 and somebody
      may still be holding it.
    */
    path: 'draft/:token/vetting',
    element: <DraftVettingRedirect />,
  },
  {
    // The result page went with the simplified flow; a bookmarked address
    // lands on the claim, which is where the flow now goes after submission.
    path: 'draft/:token/result',
    element: <DraftResultRedirect />,
  },
  /*
   * The Creator invitation flow, rebuilt from scratch on 2026-11-10.
   *
   * `/creator-invitation/:token` is the address the invitation email points
   * at, and every later page hangs below it so the token travels in the path
   * and nowhere else (§28.1). `INVITE_PAGES` in `creator-invite/invite.ts` is
   * the list of them. In pitch-demo builds `/creator-invitation/reference`
   * walks through it as a sample Creator.
   */
  { path: 'creator-invitation/:token', element: <CreatorIntroStep /> },
  { path: 'creator-invitation/:token/you', element: <CreatorProfileStep /> },
  { path: 'creator-invitation/:token/email', element: <CreatorEmailStep /> },
  { path: 'creator-invitation/:token/code', element: <CreatorCodeStep /> },
  { path: 'creator-invitation/:token/password', element: <CreatorPasswordStep /> },
  { path: 'creator-invitation/:token/match', element: <CreatorMatchStep /> },
  { path: 'creator-invitation/:token/pitch/:n', element: <CreatorPitchStep /> },
  { path: 'creator-invitation/:token/pitch/:n/application', element: <CreatorPitchApplication /> },
  { path: 'creator-invitation/:token/home', element: <CreatorHomeStep /> },
  { path: 'creator-invitation/:token/home/:page', element: <CreatorHomeStep /> },
  { path: 'creator-invitation/:token/home/:page/:campaign', element: <CreatorHomeStep /> },
  {
    /*
     * Every session-scoped CREATOR address, behind one guard.
     *
     * A pathless layout route rather than a wrapper per route: a guard that has
     * to be remembered on each new entry is one that eventually is not. Adding
     * a Creator surface inside this group inherits the check; adding one
     * outside it is a visible choice somebody made.
     *
     * The server decides access regardless: every /api/creator route is behind
     * requireRole(auth, 'affiliate') on every request. This decides rendering.
     */
    element: (
      <RequireRole allow={['affiliate']} signInPath="/signin">
        <Outlet />
      </RequireRole>
    ),
    children: [
  {
    /*
     * The Creator app, inside its own shell — Session E.
     *
     * A pathless layout route, the arrangement the guard above already uses and
     * for the same reason: chrome that has to be remembered on each new surface
     * is chrome that eventually is not. Session D built `CreatorAppShell` and
     * `CreatorHome` rendered it itself, so the four surfaces Session F added
     * shipped with no rail and no way back except the browser — a real defect,
     * found by this session's walk and fixed here rather than by adding a fifth
     * copy of the wrapper.
     */
    element: (
      <CreatorAppShell>
        <Outlet />
      </CreatorAppShell>
    ),
    children: [
  {
    /*
     * The Creator's two lists — `Active` and `Pitches` (Session E).
     *
     * Phase 08c's single list lived here and this replaces it at the same
     * address: the rail, Home, and §27.3's emails all point at it. Outside the
     * Admin shell and outside `PublicLayout` — §26 licenses dashboard density
     * in Admin only, and there is nothing here to browse.
     */
    path: 'creator/campaigns',
    element: <CreatorPitches />,
  },
  {
    /*
     * The Creator's home (Creator Flow v2 deviation 5, Session D).
     *
     * Its own address rather than a redirect from `/creator/campaigns`, because
     * the app shell it carries is what Sessions E and F hang the rest of the
     * sections off — and because a Creator who bookmarks it gets it back
     * (DNA §5.12).
     */
    path: 'creator/home',
    element: <CreatorHome />,
  },
  {
    // The one action §10 allows: `Review campaign`. Its own address, so a
    // Creator who bookmarks a campaign gets that campaign back.
    path: 'creator/campaigns/:associationId',
    element: <CreatorCampaignKit />,
  },
  {
    /*
     * Phase 12a (§14.1, §14.2, §33.2.6). The formal opportunity and the three
     * decisions, rebuilt in Session E as the reveal and the recap. Its own
     * address beside the kit: the kit is reading material, this is a commercial
     * decision, and a bookmark to either gets it back — including `?view=recap`,
     * which is why the walk is not something a reload makes you repeat.
     */
    path: 'creator/campaigns/:associationId/opportunity',
    element: <CreatorPitch />,
  },
  {
    /*
     * §17's active-partnership content list — the Creator's work surface.
     *
     * Rebuilt in Creator Flow v2 Session F at the SAME address Phase 14c gave
     * it: §27.3's emails, the Creators workspace, and whatever a Creator
     * bookmarked all point here, and moving it would have been a rename with
     * no benefit.
     */
    path: 'creator/campaigns/:associationId/partnership',
    element: <CreatorWork />,
  },
  {
    /*
     * Every campaign's money in one place (Creator Flow v2 deviation 5).
     *
     * A list of Appendix B.7 blocks from the one resolver, not a dashboard —
     * and with no withdrawal anywhere on it (§22.1).
     */
    path: 'creator/earnings',
    element: <CreatorEarnings />,
  },
  {
    // Deviation 4. Four guides that do not exist, and an interest record that
    // holds no campaign material and cannot become the §31.5 kit.
    path: 'creator/resources',
    element: <CreatorResources />,
  },
  {
    /*
     * §5.3's settings list, editable at last.
     *
     * `/creator/settings/notifications` keeps its own address — §27.7's control
     * shipped there in Phase 22c and is linked from every digest — and this
     * page embeds the same component, so the two cannot drift.
     */
    path: 'creator/settings',
    element: <CreatorSettings />,
  },
  {
    // Phase 18b (§21). The Creator's campaign close view: content verified,
    // attributed pre-orders/captures, estimated earnings as Appendix B.7, the
    // next review date, and a factual thank-you — no ranking anywhere (§30).
    path: 'creator/campaigns/:associationId/close',
    element: <CreatorCampaignClose />,
  },
        ],
      },
    ],
  },
  {
    /*
     * Every session-scoped FOUNDER address, behind one guard. Same reasoning as
     * the Creator group above. On the server every /api/founder route is behind
     * requireRole(auth, 'founder'), the §29.8 reacceptance gate, and the
     * §26.7/§22.7 standing gate, on every request.
     */
    element: (
      <RequireRole allow={['founder']} signInPath="/signin">
        <Outlet />
      </RequireRole>
    ),
    children: [
      {
    // §1.1, §5.2. Where a Founder lands after signing in. Every other Founder
    // route is `/campaigns/:campaignId/…`, so without this a valid session was
    // only useful to somebody who already had a campaign id in their history.
    // Outside both shells, for the reasons the campaign routes below document.
    path: 'campaigns',
    element: <FounderCampaigns />,
  },
  {
    /*
      Founder Flow v2 Session D (2026-08-18) — stage 3. The five §12 answers
      and the review over all eight, each its own top-level address inside the
      Founder guard.

      Addressed by CAMPAIGN rather than by the draft token every earlier page
      uses, because §10's claim invalidated it and these write through
      /api/founder/campaigns/:id/*. `FOUNDER_FLOW_PAGES` carries which
      parameter each page wants, so nothing here builds a path by hand.

      Twenty-six positions a single stateful page would destroy on reload, and
      the `?from=review` on an edit opened from Last look is in the address for
      the same reason (DNA §5.12).
    */
    path: 'campaigns/:campaignId/setup/visuals',
    element: <VisualsStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/branding',
    element: <BrandingStep />,
  },
  {
    /*
      The reference's `[data-brand]` — the second half of the branding answer,
      its own address for the reason every page in this flow has one: `vStep` 4
      is two screens there (`brandStage`), and a position held in a component's
      state is a position a reload destroys (DNA §5.12).
    */
    path: 'campaigns/:campaignId/setup/color',
    element: <ColorStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/interview',
    element: <InterviewStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/story',
    element: <StoryStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/socials',
    element: <SocialsStep />,
  },
  {
    /* The profile picture, between Socials and the page that claims the username. */
    path: 'campaigns/:campaignId/setup/profile-picture',
    element: <ProfilePictureStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/review',
    element: <DetailsStep />,
  },
  {
    /*
      Screen 16 — Your details. Added 2026-08-21, in the reference's own
      position: Last look's `allGood` is `{si: I('intake')}`, and `intake` is
      this page. Stage 3 — it writes the Founder's own account record and needs
      no `founder_seller` account, so it sits before the money below it.
    */
    path: 'campaigns/:campaignId/setup/details',
    element: <DetailsStep />,
  },
  {
    /*
      The reference's `[data-match]`, inserted immediately after its
      `[data-hello]` / Details screen. It needs no API call of its own and
      carries the campaign id forward to Creator pay.
    */
    path: 'campaigns/:campaignId/setup/match',
    element: <MatchStep />,
  },
  {
    /*
      The reference branches here: Product campaigns choose between its two
      payment cards, while Idea campaigns receive the percentage explainer.
      Both branches continue to the passive Application Review beat.
    */
    path: 'campaigns/:campaignId/setup/creator-payment',
    element: <CreatorPaymentStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/application-review',
    element: <ApplicationReviewStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/fee',
    element: <FeeStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/voice',
    element: <VoiceStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/threshold',
    element: <ThresholdStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/faqs',
    element: <FaqsStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/rewards',
    element: <RewardsStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/community',
    element: <CommunityStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/campaign-reveal',
    element: <CampaignRevealStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/campaign-ready',
    element: <CampaignReadyStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/payouts',
    element: <RetiredFounderSetupRedirect />,
  },
  {
    path: 'campaigns/:campaignId/setup/in-review',
    element: <RetiredFounderSetupRedirect />,
  },
  {
    // The affiliate parade follows the first campaign preview at this existing URL.
    path: 'campaigns/:campaignId/setup/live',
    element: <AffiliatesParadeStep />,
  },
  {
    path: 'campaigns/:campaignId/setup/creator-matches',
    element: <CreatorMatchesStep />,
  },
  {
    // The supplied dashboard starts with its own password setup. Existing
    // bookmarks and approval-email links hand directly to that intro.
    path: 'campaigns/:campaignId/setup/password',
    element: <FounderSetupTailRedirect />,
  },
  {
    /*
      Retired 2026-08-19 (Session E), and a redirect rather than a deletion.

      Phase 09a's campaign workspace lost its five §12 steps to Session D and
      its payout and listing-fee panels to Session E, so there is nothing left
      for it to render — and keeping it would be a second surface over the same
      money, which is exactly what one address for §13 and §24.6 exists to stop.

      The address stays because things point at it that this session does not
      own: the §27.3/§27.4 campaign emails sent since Phase 12, Appendix C's
      §34 walkthrough steps, and any link a Founder kept. `/draft/:token/vetting`
      was retired the same way in Session C.
    */
    path: 'campaigns/:campaignId/setup/campaign-type',
    element: <WorkspaceRedirect />,
  },
  {
    path: 'campaigns/:campaignId/setup/brand-voice',
    element: <WorkspaceRedirect />,
  },
  {
    path: 'campaigns/:campaignId/workspace',
    element: <WorkspaceRedirect />,
  },
  {
    /*
      Phase 12a's roster and Phase 13's Creator readiness, retired to redirects
      (Founder Dashboard Session C, 2026-08-19).

      Chapter 1 absorbed both: §14.5's card, the exact deadline, the full-refund
      outcome and §14.2's three responses, plus §16's thirteen-item checklist
      rendered as a section of the chapter. Two Founder surfaces over one roster
      would be two places to answer one proposal — the reasoning that retired
      `/draft/:token/vetting` in the flow's Session C and `/workspace` in its
      Session E. The addresses survive their components because §27.3/§27.4
      emails and Appendix C's §34 walk steps point at them.
    */
    path: 'campaigns/:campaignId/roster',
    element: <ChooseChapterRedirect />,
  },
  {
    // Phase 12b (§14.4, §15). The Founder's parallel campaign build and the
    // review submission. Its own address beside the workspace and roster.
    path: 'campaigns/:campaignId/build',
    element: <CampaignBuild />,
  },
  {
    // Phase 12b (§15). The Founder preview — the public campaign as a Backer
    // will see it, collecting no payment information.
    path: 'campaigns/:campaignId/preview',
    element: <CampaignPreview />,
  },
  {
    // Retired with `/roster` above — Chapter 1 renders §16's readiness as a
    // section once somebody's terms are locked.
    path: 'campaigns/:campaignId/creator-readiness',
    element: <ChooseChapterRedirect />,
  },
  {
    /*
      Retired into Chapter 2 (Session D, 2026-08-19). Phase 14c's §18 authoring
      surface is now a panel of the Live chapter, beside the Glance it belongs
      under; the address survives its component because §27's campaign emails
      point at it.
    */
    path: 'campaigns/:campaignId/updates',
    element: <LiveChapterRedirect />,
  },
  {
    /*
      Founder Dashboard Session B (2026-08-19). The Founder's home, and the
      product's first non-Admin authenticated shell: four chapters — Choose,
      Live, Get paid, Wrap — at ONE address.

      The address does not move. The setup flow's final handoff, every §27 email
      that points here, and any bookmark all keep working; the
      chapter is `?chapter=` beneath it (DNA §5.12), so a position survives a
      reload without minting a second address for one campaign.

      All four chapters are built (Sessions C, D, E and F); `/roster`,
      `/creator-readiness`, `/updates`, `/results` and `/fulfillment` all
      redirect into them.
    */
    path: 'campaigns/:campaignId/home',
    element: <FounderHome />,
  },
  {
    /*
      The Founder's practice run (2026-11-16): the homepage on its sample
      campaign, with one task and one hint at a time. Skipping or finishing
      goes to `/home`, the Founder's own.
    */
    path: 'campaigns/:campaignId/home/practice',
    element: <FounderHomePractice />,
  },
  {
    /*
      The Founder's campaign page as a backer sees it (2026-11-20): the page
      Manage Shop shows, with none of the editor round it. The link under the
      shop's name at the top of the homepage opens it in a tab of its own.
    */
    path: 'campaigns/:campaignId/page',
    element: <FounderCampaignPage />,
  },
  {
    /*
      Retired into Chapter 3 (Session E, 2026-08-19). Phase 18b's §21 results —
      the waiting state, every §21 number, and the Admin-reviewed "what this
      does and does not prove" — are now a panel of the Get paid chapter, beside
      the §22.3 schedule they decide. The address survives its component because
      §27's `Results ready` message points at it.
    */
    path: 'campaigns/:campaignId/results',
    element: <PaidChapterRedirect />,
  },
  {
    /*
      Retired into Chapter 3 (Session E, 2026-08-19). Phase 21a's four §22.5
      obligations, the commitment history with the original first, the §22.6
      change path, and the §22.4 Day 14 checklist are panels of the Get paid
      chapter. The address survives because §27's Day-14 and delivery messages
      point at it.
    */
    path: 'campaigns/:campaignId/fulfillment',
    element: <PaidChapterRedirect />,
  },
  {
    /*
      §19's operational share, §20's Explore section 10, and §25.7's ask
      (Founder Dashboard Session F, 2026-08-19).

      A PAGE rather than a chapter, which is the supplied reference's own
      architecture: a chapter's home is a hub, and the list of people behind the
      numbers is its own page reached by a link and left by a back control. It
      is linked from Chapter 2 (a live campaign has people to support) and from
      Chapter 4 (a finished one has rewards to deliver), so it belongs to
      neither and sits at its own address.
    */
    path: 'campaigns/:campaignId/backers',
    element: <BackersPage />,
  },
  {
    // Session G (§5.2). The eleven settings §5.2 names, at one address.
    //
    // The ACCOUNT-level address Phase 22c opened, widened to what §5.2
    // actually lists. Its reasoning is unchanged and still applies: it is
    // deliberately not on the campaign home, because §27.7 says notification
    // history must not turn the Founder home into a widget dashboard or
    // override the one ranked Act item, and its own address is what makes
    // that structural.
    //
    // Account-level rather than campaign-scoped, for the reason Phase 22c's
    // page recorded when it was the only one: `founder_claim_profiles` is
    // unique per campaign, so a Founder with two campaigns would otherwise
    // have two settings pages and correcting a phone number on one would
    // leave the other saying something else.
    path: 'settings',
    element: <SettingsPage />,
  },
  {
    // Phase 22c's own address, retired to a redirect.
    //
    // The digest control and the notification history are now a section of
    // `/settings` — two Founder surfaces over one preference would be two
    // places to answer one question, the reasoning that retired `/roster`,
    // `/updates`, `/results` and `/fulfillment` into the four chapters. The
    // address survives its page because it is the one account-level route the
    // product has had, and something may still point at it.
    path: 'settings/notifications',
    element: <Navigate to="/settings" replace />,
  },
    ],
  },
  {
    // The Creator's half of the same page. Its own one-route guard group rather
    // than being moved up into the Creator block, so the Creator routes stay in
    // one contiguous run in the order they were built.
    element: (
      <RequireRole allow={['affiliate']} signInPath="/signin">
        <Outlet />
      </RequireRole>
    ),
    children: [
      {
        path: 'creator/settings/notifications',
        element: <CreatorNotificationSettings />,
      },
    ],
  },
  {
    // Phase 10b (§32.2, §13). Where Stripe sends someone back to. Two landing
    // points — finished, and link-expired — and both land on one of §13's four
    // human-readable states rather than on a spinner. Outside both shells: this
    // is reached by returning from a third party, not by browsing.
    path: 'stripe/return',
    element: <StripeReturn event="returned" />,
  },
  {
    path: 'stripe/refresh',
    element: <StripeReturn event="refreshed" />,
  },
  {
    // Phase 04 (§5.5). One route for every token failure — invalid, expired,
    // revoked, claimed, malformed, rate-limited, never-existed. Deliberately
    // takes no parameter and reads no state: anything this page could vary on
    // is something a caller could measure to learn whether a link, an account,
    // or a draft exists. It stands outside the public shell for the same
    // reason — a site nav is a list of things to probe.
    path: 'link-unavailable',
    element: <LinkUnavailable />,
  },
  {
    // The help page, in the 404 page's own shell (2026-11-30): one answer, how to reach a person, with nothing
    // crowding it. Still outside every guard (see the note in PublicLayout's children above).
    path: 'support',
    element: <SupportPage />,
  },
  {
    // Exception pages own a deliberately minimal shell. Keeping this catch-all
    // outside PublicLayout prevents the marketing nav, footer, and chat from
    // crowding the one answer somebody needs after following a bad address.
    path: '*',
    element: <NotFoundSurface />,
  },
];

function registerPilotLoaders(routes: RouteObject[]) {
  for (const route of routes) {
    if (route.children) registerPilotLoaders(route.children);
    if (
      route.path === 'campaign/:campaignId' ||
      route.path?.startsWith('draft/:token') ||
      route.path?.startsWith('campaigns/:campaignId/') ||
      route.path?.startsWith('creator/campaigns/:associationId') ||
      route.path === 'creator/earnings' ||
      route.path === 'admin/founders/:prospectId?'
    ) {
      route.loader = pilotRedirect;
      // A cold visit waits for the ownership lookup before rendering the destination.
      route.hydrateFallbackElement = route.path === 'campaign/:campaignId' ? (
        <div className="campaign-host__loading" role="status">
          <img src="/assets/proovd-logo.svg" alt="Proovd" />
          <h1>Opening this campaign page…</h1>
        </div>
      ) : <PageLoading />;
    }
  }
}
registerPilotLoaders(rootChildren);

if (Gallery) {
  rootChildren.push({
    path: '_gallery',
    element: (
      <Suspense fallback={<PageLoading />}>
        <Gallery />
      </Suspense>
    ),
  });
}

export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: <Root />,
    children: rootChildren,
  },
];

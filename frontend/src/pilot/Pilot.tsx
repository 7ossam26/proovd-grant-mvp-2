import { useEffect, useState, useRef, useLayoutEffect } from "react";
import { useNavigate, useParams } from "react-router";
import {
  FlowPage,
  HelpDrawer,
  startFlowTransition,
} from "../surfaces/founder-flow/FlowPage.js";
import { VerifyScreen } from "../surfaces/founder-flow/EmailStep.js";
import { CodeScreen } from "../surfaces/founder-flow/CodeStep.js";
import { PasswordFields } from "../surfaces/founder-flow/DraftPasswordStep.js";
import { DemoCalendar } from "../surfaces/founder-flow/InterviewStep.js";
import { PilotPositioning } from "../surfaces/founder-flow/PositioningStep.js";
import { PilotAnswer } from "../surfaces/founder-flow/ConfirmAnswer.js";
import { ScribbleInvitation } from "../surfaces/founder-flow/scribble-invitation.js";
import { ReachScreen } from "../surfaces/founder-flow/ReachStep.js";
import { PanelShell } from "../features/admin/PanelShell.js";
import { SurfaceLoading } from "../features/public/states.js";
import { motionLive } from "../components/anim.js";
import { invalidateSession } from "../lib/session.js";
import { Overview, type Report } from "./Overview.js";
import { PlansBilledMenu } from "../surfaces/founder-flow/PlansBilledMenu.js";
import "../surfaces/founder-flow/plans-desk.css";
import { ProfilePictureScreen } from "../surfaces/founder-flow/ProfilePictureStep.js";
import { Picture } from "./Picture.js";
import "./pilot.css";

type Field = {
  key: string;
  label: string;
  type: string;
  value?: string | boolean | number;
  choices?: string[];
  optional?: boolean;
  when?: [string, string];
};
type Task = {
  invitation?: { name: string; product: string };
  audience?: { product: string; followers?: number };
  review?: {
    plan: string;
    version: string;
    payment: string;
    access: string;
    support: string;
  };
  media?: string;
  logo?: string;
  notice?: string;
  kind: string;
  title: string;
  hint?: string;
  button?: string;
  fields?: Field[];
  details?: string[];
  checkout?: { seller: string[]; policies: string[] };
  help?: string;
  links?: { label: string; url: string }[];
  secondary?: Task[];
};
type View = {
  report?: Report;
  name?: string;
  page: Task;
  revision: number;
  stage?: string;
};
type Values = Record<string, string | boolean | number>;

function external(raw: string) {
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (
      !u.username &&
      !u.password &&
      u.hostname.includes(".") &&
      !/\s/.test(raw)
    )
      return u.href;
  } catch {}
  return undefined;
}
function Control({
  f,
  value,
  change,
}: {
  f: Field;
  value: string | number | boolean;
  change: (v: string | boolean) => void;
}) {
  const id = "pilot-" + f.key;
  const common = { id, required: !f.optional, name: f.key };
  if (f.type === "checkbox")
    return (
      <label className="pilot-check">
        <input
          {...common}
          type="checkbox"
          checked={!!value}
          onChange={(e) => change(e.target.checked)}
        />
        {f.label}
      </label>
    );
  if (f.key === "billing" && f.choices)
    return (
      <div className="pilot-field pilot-billing">
        <span>{f.label}</span>
        <PlansBilledMenu
          value={String(value)}
          choices={f.choices.map((label) => ({ label, value: label }))}
          onChoose={change}
        />
      </div>
    );
  if (["visuals", "logo"].includes(f.key) && f.type === "text")
    return (
      <div className="pilot-field">
        <label htmlFor={id}>{f.label}</label>
        {!String(value).startsWith("data:") && (
          <input
            {...common}
            type="text"
            value={String(value)}
            onChange={(e) => change(e.target.value)}
          />
        )}
        <Picture name={f.key} value={String(value)} change={change} />
      </div>
    );
  if (f.choices)
    return (
      <fieldset>
        <legend>{f.label}</legend>
        {f.key === "avatar" && (
          <Picture name="avatar" value={String(value)} change={change} />
        )}
        {f.choices.map((item) => (
          <label className="pilot-check" key={item}>
            <input
              name={f.key}
              type="radio"
              required={!f.optional && !String(value).startsWith("data:image/")}
              checked={value === item}
              onChange={() => change(item)}
            />
            {f.key === "avatar" ? (
              <img
                width="48"
                height="48"
                alt={"Portrait " + item}
                src={"/assets/avatars/avatar-" + item + ".webp"}
              />
            ) : f.key === "slot" ||
              (f.key === "interview" && item !== "Skip") ? (
              new Date(item).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "long",
              })
            ) : (
              item
            )}
          </label>
        ))}
      </fieldset>
    );
  if (f.key === "code" && f.optional)
    return <Referral value={String(value)} change={change} />;
  const href = f.type === "site" ? external(String(value)) : undefined;
  return (
    <div className="pilot-field">
      <label htmlFor={id}>{f.label}</label>
      {f.type === "textarea" ? (
        <textarea
          {...common}
          value={String(value)}
          rows={4}
          onChange={(e) => change(e.target.value)}
        />
      ) : (
        <input
          {...common}
          type={f.type === "site" ? "text" : f.type}
          {...(f.key === "code" && !f.optional && f.label === "Email code"
            ? {
                inputMode: "numeric" as const,
                maxLength: 6,
                pattern: "[0-9]{6}",
              }
            : {})}
          value={String(value)}
          autoComplete={f.type === "password" ? "new-password" : "off"}
          onChange={(e) => change(e.target.value)}
        />
      )}
      {href && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          href={href}
        >
          Open Website
        </a>
      )}
    </div>
  );
}
function Referral({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <div className="pilot-field">
      <label htmlFor="pilot-code">Have a referral code?</label>
      <input
        id="pilot-code"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          change("");
        }}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            setDraft("");
            change("");
          }}
        >
          Remove Code
        </button>
      ) : (
        <button
          type="button"
          disabled={!draft.trim()}
          onClick={() => change(draft.trim())}
        >
          Apply Code
        </button>
      )}
    </div>
  );
}
function AccessGuide() {
  const guide = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!motionLive() || !guide.current) return;
    const animations = Array.from(guide.current.children).map((el, i) =>
      el.animate(
        [
          { opacity: 0, transform: "translateY(12px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 450, delay: i * 70, easing: "ease-out", fill: "backwards" },
      ),
    );
    return () => animations.forEach((a) => a.cancel());
  }, []);
  return (
    <div className="pilot-fields" ref={guide}>
      <p>
        Give access within 48 hours of mutual acceptance and receiving any
        needed details. The calendar month starts on first activation. For
        one-time products, give equivalent temporary access.
      </p>
      <p>
        <b>Code</b> · Send a single-use code with the redemption URL.
      </p>
      <p>
        <b>Invitation</b> · Generate a private link for one account.
      </p>
      <p>
        <b>Manual</b> · Activate the email the affiliate agrees to share.
      </p>
    </div>
  );
}
function Allowance({
  page,
  busy,
  error,
  confirm,
  back,
}: {
  page: Task;
  busy: boolean;
  error: string;
  confirm: (values: Values) => void;
  back?: () => void;
}) {
  const get = (key: string) => page.fields!.find((f) => f.key === key)!;
  const [limited, unlimited] = get("mode").choices!;
  const [scope, setScope] = useState(String(get("scope").value ?? ""));
  const [amount, setAmount] = useState(String(get("amount").value ?? ""));
  const [free, setFree] = useState(get("mode").value === unlimited);
  const [ready, setReady] = useState(false);
  const [promise, setPromise] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useLayoutEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [ready]);
  const go = (next: boolean) => {
    moved.current = true;
    setPromise(false);
    setReady(next);
  };
  const valid = scope.trim() && (free || amount.trim());
  return (
    <form
      className="pilot pilot-allowance"
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || busy) return;
        if (!ready) {
          go(true);
          return;
        }
        if (promise)
          confirm({
            scope,
            mode: free ? unlimited : limited,
            ...(free ? {} : { amount }),
            promise,
          });
      }}
    >
      <h1 tabIndex={-1} ref={heading}>
        {ready ? "How to give access" : page.title}
      </h1>
      {ready ? (
        <div className="pilot-fields">
          <div className="pilot-policy-note">
            <strong>{scope}</strong>
            <p>{free ? "No credits or usage limits" : amount}</p>
          </div>
          <AccessGuide />
          <label className="pilot-check">
            <input
              type="checkbox"
              checked={promise}
              required
              onChange={(e) => setPromise(e.target.checked)}
            />
            {get("promise").label}
          </label>
        </div>
      ) : (
        <>
          {page.hint && <p>{page.hint}</p>}
          <div className="pilot-fields">
            <Control
              f={get("scope")}
              value={scope}
              change={(v) => setScope(String(v))}
            />
            <div
              className="pilot-amount"
              inert={free || undefined}
              aria-hidden={free}
              data-motion={motionLive()}
              data-folded={free}
            >
              <div>
                <Control
                  f={{ ...get("amount"), optional: free }}
                  value={amount}
                  change={(v) => setAmount(String(v))}
                />
              </div>
            </div>
            <label className="pilot-check">
              <input
                type="checkbox"
                checked={free}
                onChange={(e) => setFree(e.target.checked)}
              />
              {unlimited}
            </label>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        type="submit"
        className="pilot-primary"
        disabled={busy || !valid || (ready && !promise)}
      >
        {ready ? page.button : "Next"}
      </button>
      {(ready || back) && (
        <button
          type="button"
          disabled={busy}
          onClick={() => (ready ? go(false) : back?.())}
        >
          {ready ? "Edit allowance" : "Back"}
        </button>
      )}
    </form>
  );
}
export default function Pilot() {
  const { role, id, token } = useParams();
  const order =
    role === "buyer" && !window.location.hash
      ? new URLSearchParams(window.location.search).get("order")
      : null;
  const endpoint = token
    ? "/api/draft/" + encodeURIComponent(token) + "/pilot"
    : "/api/" +
      role +
      "/pilot/" +
      id +
      (order ? "?order=" + encodeURIComponent(order) : "");
  return (
    <Journey
      key={endpoint}
      endpoint={endpoint}
      admin={role === "admin"}
      draft={!!token}
    />
  );
}
function Journey({
  endpoint,
  admin,
  draft,
}: {
  endpoint: string;
  admin: boolean;
  draft: boolean;
}) {
  const [view, setView] = useState<View>();
  const planDrafts = useRef(new Map<string, Values>());
  const [portrait, setPortrait] = useState<File>();
  const [editingPhoto, setEditingPhoto] = useState(true);
  const [referral, setReferral] = useState("");
  const noticeLink = (
    <a href="/api/pilot/privacy" target="_blank" rel="noreferrer noopener">
      Privacy and Tracking
    </a>
  );
  const [selected, setSelected] = useState<Task>();
  const checkoutTitle = useRef<HTMLHeadingElement>(null);
  const quoteStep = selected?.kind.startsWith("quote-");
  const checkoutStep = quoteStep || selected?.kind.startsWith("pay-");
  useLayoutEffect(() => {
    const title = checkoutTitle.current;
    if (!checkoutStep || !title) return;
    document.scrollingElement?.scrollTo?.({ top: 0, behavior: "instant" });
    title.focus({ preventScroll: true });
  }, [selected?.kind, checkoutStep]);
  const [values, setValues] = useState<Values>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState<"choose" | "details" | "calendar">(
    "choose",
  );
  const positioningDraft = useRef<string | undefined>(undefined);
  const request = useRef(crypto.randomUUID());
  const navigate = useNavigate();
  function select(page: Task, back = false) {
    if (back && !admin) startFlowTransition(-1);
    if (
      selected &&
      (selected.kind === "plan" || selected.kind.startsWith("edit-"))
    )
      planDrafts.current.set(selected.kind, values);
    setValues(
      planDrafts.current.get(page.kind) ??
        Object.fromEntries(
          (page.fields ?? []).map((f) => [
            f.key,
            (page.kind === "positioning" && f.key === "answer"
              ? positioningDraft.current
              : undefined) ??
              f.value ??
              (f.type === "checkbox" ? false : ""),
          ]),
        ),
    );
    request.current = crypto.randomUUID();
    setChecking(page.kind === "rescheduleDemo" ? "calendar" : "choose");
    setSelected(page);
    setError("");
  }
  useEffect(() => {
    if (
      view?.page.kind !== "checking" ||
      view.page.links?.some((l) =>
        l.url.startsWith("https://checkout.stripe.com/"),
      )
    )
      return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 2500);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [view]);
  async function load(signal?: AbortSignal) {
    setError("");
    try {
      const token = window.location.hash.match(
        /^#recover=([a-f0-9]{64})$/,
      )?.[1];
      let expired = false;
      if (token && endpoint.startsWith("/api/buyer/")) {
        const result = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "recover",
            revision: 0,
            requestId: crypto.randomUUID(),
            values: { token },
          }),
          signal,
        });
        expired = !result.ok;
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname,
        );
      }
      const r = await fetch(endpoint, { signal, cache: "no-store" });
      if (!r.ok) throw Error();
      const data: View = await r.json();
      if (signal?.aborted) return;
      const code = new URLSearchParams(window.location.search).get("ref");
      if (code && data.page.kind === "shop") {
        setReferral(code);
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname,
        );
      }
      setView(data); // Includes the scoped hosted payment link, when available.
      select(
        expired
          ? (data.page.secondary?.find((x) => x.kind === "find") ?? data.page)
          : new URLSearchParams(window.location.search).get("view") ===
              "preview"
            ? (data.page.secondary?.find((t) => t.kind === "previewShop") ??
              data.page)
            : new URLSearchParams(window.location.search).get("view") === "demo"
              ? (data.page.secondary?.find((t) => t.kind === "demoRoom") ??
                data.page)
              : data.page,
      );
      planDrafts.current.clear();
      if (expired)
        setError("Link expired. Find your purchase to get a fresh link.");
    } catch {
      if (!signal?.aborted)
        setError(
          draft
            ? "This invitation is unavailable."
            : "We couldn’t open this page.",
        );
    }
  }
  useEffect(() => {
    const ac = new AbortController();
    void load(ac.signal);
    return () => ac.abort();
  }, [endpoint]);
  if (!view || !selected)
    return error ? (
      <section className="pilot">
        <h1>{error}</h1>
        <button onClick={() => void load()}>Try Again</button>
        {draft && <a href="/support">Get a new invitation</a>}
      </section>
    ) : (
      <SurfaceLoading subject="your page" reference="Proovd" />
    );
  const previewing = selected.kind === "previewShop";
  const page = previewing
    ? {
        ...selected,
        title: selected.hint ?? selected.title,
        hint: "Preview only. Purchases are disabled.",
      }
    : selected;
  const checkProduct = page.kind === "check";
  const seller = page.kind === "connect";
  const initialSeller =
    seller && !page.fields?.find((f) => f.key === "route")?.value;
  const choosing = (initialSeller || checkProduct) && checking === "choose";
  const schedule = checkProduct && values.method === "Live demo";
  const fields = (page.fields ?? []).filter(
    (f) =>
      (!f.when || values[f.when[0]] === f.when[1]) &&
      (!seller ||
        (initialSeller && checking === "choose"
          ? f.key === "route"
          : f.key !== "route")) &&
      (!checkProduct ||
        (checking === "choose"
          ? f.key === "method"
          : !["method", "slot", "service"].includes(f.key))),
  );
  const planErrors: Record<string, string> = {};
  if (page.kind === "plan" || page.kind.startsWith("edit-")) {
    const floor = values.entry === true ? 1800 : 2000;
    const cents = (v: string) => {
      const [i, d = ""] = v.split(".");
      return Number(i) * 100 + Number(d.padEnd(2, "0"));
    };
    for (const key of ["discount", "price", "intro"]) {
      if (key === "intro" && values.billing !== "Monthly") continue;
      const raw = String(values[key] ?? "");
      if (!raw) continue;
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw))
        planErrors[key] = "Enter a USD amount with up to two decimal places.";
      else if (
        key !== "discount" &&
        !planErrors.discount &&
        cents(raw) - cents(String(values.discount || 0)) < floor
      )
        planErrors[key] =
          "Use at least $" + floor / 100 + " after the discount.";
    }
  }
  const valid =
    Object.keys(planErrors).length === 0 &&
    fields.every((f) =>
      page.kind === "claim" && f.key === "password"
        ? String(values.password ?? "").length >=
          (page.button === "Sign In" ? 8 : 12)
        : f.optional || typeof values[f.key] === "number" || !!values[f.key],
    );
  async function submit(alternate?: { kind: string; values: Values }) {
    if (busy || !view) return false;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: alternate?.kind ?? page.kind,
          revision: view.revision,
          requestId: request.current,
          values:
            alternate?.values ??
            Object.fromEntries(fields.map((f) => [f.key, values[f.key]])),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Check your answers and try again.");
        return false;
      }
      if (page.kind === "positioning") positioningDraft.current = undefined;
      if (result.message) {
        select({ kind: "confirmation", title: result.message });
        return true;
      }
      if (result.hosted) {
        const destination = new URL(result.hosted);
        if (destination.origin !== "https://connect.stripe.com") throw Error();
        window.location.assign(destination.href);
        return true;
      }
      if (result.go) {
        invalidateSession();
        void navigate(result.go, { replace: true });
      } else await load();
      return true;
    } catch {
      setError("We couldn’t save your answer. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  const help = {
    title: page.title,
    body:
      page.help ??
      "Your progress is saved when you continue. Return from your invitation or account.",
  };
  if (page.kind === "profile" && editingPhoto) {
    if (portrait)
      return (
        <main className="pilot" data-field="avatar">
          <h1>Frame your picture</h1>
          <Picture
            initialFile={portrait}
            name="avatar"
            value=""
            cancel={() => setPortrait(undefined)}
            change={(avatar) => {
              setValues((v) => ({ ...v, avatar }));
              setPortrait(undefined);
            }}
          />
          <button type="button" onClick={() => setPortrait(undefined)}>
            Back
          </button>
        </main>
      );
    return (
      <FlowPage pageId="profile-picture" param="" pilotHelp={help}>
        <ProfilePictureScreen
          campaignId=""
          pilot={{
            value: String(values.avatar ?? ""),
            upload: setPortrait,
            confirm: (avatar) => {
              setValues((v) => ({ ...v, avatar }));
              setEditingPhoto(false);
            },
            back: () => {
              if (values.avatar) setEditingPhoto(false);
              else navigate(-1);
            },
          }}
        />
      </FlowPage>
    );
  }
  if (page.kind === "accept" && page.invitation)
    return (
      <FlowPage pageId="invite" param="" pilotHelp={help}>
        <ScribbleInvitation
          pilot
          busy={busy}
          error={error}
          recipientName={page.invitation.name}
          productName={page.invitation.product}
          onAccept={() => void submit()}
          renderHelp={(className, tabIndex) => (
            <HelpDrawer
              pageId="invite"
              param=""
              topicOverride={help}
              trigger={
                <button type="button" className={className} tabIndex={tabIndex}>
                  HELP
                </button>
              }
            />
          )}
        />
      </FlowPage>
    );
  if (
    page.button !== "Resubmit" &&
    (page.kind === "problem" || page.kind === "solution")
  )
    return (
      <FlowPage key={page.kind} pageId={page.kind} param="" pilotHelp={help}>
        <PilotAnswer
          kind={page.kind}
          initial={String(values.answer ?? "")}
          busy={busy}
          error={error}
          confirm={(answer) =>
            void submit({ kind: page.kind, values: { answer } })
          }
        />
      </FlowPage>
    );
  if (page.kind === "reach" && page.audience && !error)
    return (
      <FlowPage pageId="reach" param="" pilotHelp={help}>
        <ReachScreen
          token=""
          productName={page.audience.product}
          viewsCount={page.audience.followers || null}
          pilot={{ next: () => void submit(), hint: page.hint }}
        />
      </FlowPage>
    );
  if (
    page.kind === "positioning" &&
    (page.secondary || page.button === "Resubmit")
  )
    return (
      <FlowPage pageId="positioning" param="" pilotHelp={help}>
        <PilotPositioning
          title={page.title}
          correction={page.button === "Resubmit" ? page.hint : undefined}
          initial={String(values.answer ?? "")}
          busy={busy}
          error={error}
          change={(v) => {
            positioningDraft.current = v;
            request.current = crypto.randomUUID();
          }}
          edit={(kind) => {
            const target = page.secondary?.find((t) => t.kind === kind);
            if (target) select(target, true);
          }}
          confirm={async (answer) => {
            await submit({ kind: page.kind, values: { answer } });
          }}
        />
      </FlowPage>
    );
  if (draft && page.kind === "email")
    return (
      <FlowPage pageId="email" param="" pilotHelp={help}>
        <VerifyScreen
          token=""
          pilot={{
            email: String(values.email),
            error,
            send: async (email) => {
              await submit({ kind: "email", values: { email } });
            },
          }}
        />
      </FlowPage>
    );
  if (draft && page.kind === "verify") {
    const email = String(page.secondary?.[0].fields?.[0].value ?? "");
    return (
      <FlowPage pageId="code" param="" pilotHelp={help}>
        <CodeScreen
          token=""
          pilot={{
            email,
            error,
            verify: (code) => submit({ kind: "verify", values: { code } }),
            resend: () => submit({ kind: "email", values: { email } }),
          }}
        />
      </FlowPage>
    );
  }
  if (draft && page.kind === "claim" && page.button !== "Sign In")
    return (
      <FlowPage pageId="draft-password" param="" pilotHelp={help}>
        <PasswordFields
          pilot={{
            error,
            restart: () => void load(),
            save: async (password) => {
              await submit({ kind: "claim", values: { password } });
            },
          }}
        />
      </FlowPage>
    );
  if (
    (checkProduct || page.kind === "rescheduleDemo") &&
    checking === "calendar"
  ) {
    const reschedule = page.kind === "rescheduleDemo";
    const back = () => {
      setError("");
      if (reschedule) select(view.page, true);
      else setChecking("details");
    };
    return (
      <FlowPage pageId="interview" param="" pilotHelp={help}>
        <DemoCalendar
          slots={page.fields?.find((f) => f.key === "slot")?.choices ?? []}
          service={String(values.service ?? "")}
          busy={busy}
          error={error}
          back={back}
          reschedule={reschedule}
          confirm={(slot, service) =>
            void submit({
              kind: page.kind,
              values: reschedule
                ? { slot, service }
                : {
                    ...Object.fromEntries(
                      fields.map((f) => [f.key, values[f.key]]),
                    ),
                    method: "Live demo",
                    slot,
                    service,
                  },
            })
          }
          reload={async () => {
            try {
              const r = await fetch(endpoint, { cache: "no-store" });
              if (!r.ok) throw Error();
              const next: View = await r.json();
              if (next.revision !== view.revision) {
                await load();
                return;
              }
              const current =
                next.page.kind === page.kind
                  ? next.page
                  : next.page.secondary?.find((t) => t.kind === page.kind);
              if (!current) throw Error();
              setSelected(current);
              setError("");
            } catch {
              setError("Could not refresh the calendar. Try again.");
            }
          }}
        />
      </FlowPage>
    );
  }
  if (page.kind === "allowance")
    return (
      <FlowPage pageId="pilot-allowance" param="" pilotHelp={help}>
        <Allowance
          page={page}
          error={error}
          busy={busy}
          back={page !== view.page ? () => select(view.page, true) : undefined}
          confirm={(values) => void submit({ kind: "allowance", values })}
        />
      </FlowPage>
    );
  if (page.kind === "shop" || previewing) {
    const plans = page.secondary!.filter((t) => t.kind.startsWith("quote-"));
    const find = page.secondary!.find((t) => t.kind === "find")!;
    return (
      <main className="pilot-store">
        <div className="pilot-cover">
          {page.media ? (
            <img
              src={page.media}
              referrerPolicy="no-referrer"
              alt={page.title}
            />
          ) : (
            <strong>{page.title.slice(0, 1)}</strong>
          )}
        </div>
        <div className="pilot pilot-sale">
          <header>
            {page.logo ? (
              <img
                src={page.logo}
                alt={page.details?.[1]}
                referrerPolicy="no-referrer"
              />
            ) : (
              <b>{page.details?.[1]}</b>
            )}
            {previewing ? (
              <button onClick={() => select(view.page, true)}>
                Back to campaign
              </button>
            ) : (
              <button onClick={() => select(find)}>Find my purchase</button>
            )}
          </header>
          <nav aria-label="Product">
            <a href="#product">The app</a>
            <a href="#plans">Plans</a>
            {page.details?.[5] && <a href="#update">Updates</a>}
            <a href="#questions">Questions</a>
          </nav>
          <h1 id="product">{page.title}</h1>
          <p>{page.details?.[0]}</p>
          <strong>{page.hint}</strong>
          {referral && (
            <section aria-label="Referral tracking">
              <p>Remember this referral for up to 30 days? {noticeLink}</p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const response = await fetch(endpoint, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        kind: "track",
                        revision: view.revision,
                        requestId: request.current,
                        values: { code: referral, consent: true },
                      }),
                    });
                    if (!response.ok) throw Error();
                    setReferral("");
                    setError("");
                    request.current = crypto.randomUUID();
                  } catch {
                    setError(
                      "We couldn’t save this referral. Try again or enter the code at checkout.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Remember Referral
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setReferral("");
                  setError("");
                }}
              >
                Skip
              </button>
              {error && <p role="alert">{error}</p>}
            </section>
          )}
          {plans.length === 1 ? (
            <button
              className="pilot-primary"
              disabled={previewing}
              onClick={() => select(plans[0])}
            >
              {plans[0].title}
            </button>
          ) : (
            <a className="pilot-primary" href="#plans">
              See plans
            </a>
          )}
          {page.details?.[2] && <p>{page.details[2]}</p>}
          <section id="plans">
            {plans.map((plan) => (
              <article key={plan.kind}>
                <p>{plan.details?.[0]}</p>
                {plan.details?.[1] && (
                  <p className="pilot-plan-summary">{plan.details[1]}</p>
                )}
                {plan.details?.includes("Includes the private community.") && (
                  <p>Includes the private community.</p>
                )}
                <button
                  className="pilot-primary"
                  disabled={previewing}
                  onClick={() => select(plan)}
                >
                  {plan.title}
                </button>
              </article>
            ))}
          </section>
          {page.details?.[5] && (
            <section id="update">
              <h2>Updates</h2>
              <p>{page.details[5]}</p>
            </section>
          )}
          <section id="questions">
            <h2>Questions</h2>
            <details>
              <summary>When can I start using the product?</summary>
              <p>{page.details?.[3]}</p>
            </details>
            <details>
              <summary>How do I cancel or request a refund?</summary>
              <p>{page.details?.[4]}</p>
            </details>
          </section>
          <a href="mailto:support@proovd.co">Get help</a>
          {!referral && noticeLink}
          <div className="pilot-policy-links">
            {page.links
              ?.filter((link) => !["/privacy", "/cookies"].includes(link.url))
              .map((link) => (
                <a
                  key={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  href={link.url}
                >
                  {link.label}
                </a>
              ))}
          </div>
        </div>
      </main>
    );
  }
  const runs = [view.page, ...(view.page.secondary ?? [])].filter(
    (t) => t.review,
  );
  const policy = page.kind === "policies";
  const fieldControl = (f: Field) => (
    <div key={f.key} data-field={f.key}>
      <Control
        f={f}
        value={values[f.key] ?? ""}
        change={(v) => {
          request.current = crypto.randomUUID();
          if (page.kind === "positioning" && f.key === "answer")
            positioningDraft.current = String(v);
          setValues((old) => ({
            ...old,
            [f.key]: v,
            ...(policy && f.type !== "checkbox"
              ? { minimum: false, terms: false, rules: false }
              : {}),
            ...(page.kind === "website" && f.key !== "authorized"
              ? { authorized: false }
              : {}),
          }));
        }}
      />
      {planErrors[f.key] && <p role="alert">{planErrors[f.key]}</p>}
    </div>
  );
  const collectionLinks = [
    ...(page.links ?? []).filter(
      (link) => !["/privacy", "/cookies"].includes(link.url),
    ),
    ...(fields.length || page.links?.some((link) => link.url === "/privacy")
      ? [{ label: "Privacy and Tracking", url: "/api/pilot/privacy" }]
      : []),
  ];
  const links = collectionLinks.map((link) => (
    <a key={link.url} rel="noreferrer noopener" target="_blank" href={link.url}>
      {link.label}
    </a>
  ));
  const planTabs =
    view.page.kind === "preview" &&
    (page.kind === "preview" ||
      page.kind === "plan" ||
      page.kind.startsWith("edit-"))
      ? view.page.secondary?.filter(
          (t) => t.kind === "plan" || t.kind.startsWith("edit-"),
        )
      : undefined;
  // The order and seller stay visible. Policy documents have a single
  // expandable reading area, before acceptance and payment.
  const policies = page.checkout?.policies ?? [];
  const form = (
    <form
      data-checkout={checkoutStep || undefined}
      className={
        page.kind === "plan" || page.kind.startsWith("edit-")
          ? "pilot pilot-plans"
          : policy
            ? "pilot pilot-policies"
            : choosing
              ? "pilot pilot-check-method"
              : "pilot"
      }
      onSubmit={(e) => {
        e.preventDefault();
        if (seller) {
          if (choosing) {
            setChecking("details");
            return;
          }
          void submit({ kind: "connect", values });
          return;
        }
        if (checkProduct) {
          if (checking === "choose") {
            setChecking("details");
            return;
          }
          if (schedule) {
            setChecking("calendar");
            return;
          }
          void submit({
            kind: "check",
            values: {
              method: values.method,
              ...Object.fromEntries(fields.map((f) => [f.key, values[f.key]])),
            },
          });
          return;
        }
        void submit();
      }}
    >
      {admin && page.review && (
        <section aria-label="Plan checks" className="pilot-matrix">
          <h2>Plan checks</h2>
          <p>Local simulation · Offer {page.review.version}</p>
          {runs.map((run) => (
            <button
              key={run.kind}
              type="button"
              aria-pressed={run.kind === page.kind}
              disabled={busy}
              onClick={() => select(run)}
            >
              <strong>{run.review!.plan}</strong>
              <span>Payment {run.review!.payment}</span>
              <span>Access {run.review!.access}</span>
              <span>Support {run.review!.support}</span>
            </button>
          ))}
        </section>
      )}
      <h1
        ref={checkoutTitle}
        tabIndex={checkoutStep ? -1 : undefined}
        aria-label={checkoutStep ? page.title : undefined}
        data-anim={checkoutStep ? undefined : "head"}
      >
        {checkoutStep ? (
          // Animate the copy only. Hiding the focus target resets keyboard focus on mobile.
          <span data-anim="head">{page.title}</span>
        ) : checkProduct && checking === "details" ? (
          schedule ? (
            "What should we check?"
          ) : (
            "Invite a reviewer"
          )
        ) : (
          page.title
        )}
      </h1>
      {page.hint &&
        !page.review &&
        (!checkProduct || checking === "choose") && (
          <p data-anim="sub">{page.hint}</p>
        )}
      {planTabs?.length ? (
        <nav className="pilot-plan-tabs" aria-label="Plans">
          {[
            ...planTabs.filter((t) => t.kind !== "plan"),
            ...planTabs.filter((t) => t.kind === "plan"),
            view.page,
          ].map((t) => (
            <button
              type="button"
              key={t.kind}
              aria-pressed={page.kind === t.kind}
              disabled={busy}
              onClick={() => select(t)}
            >
              {t.kind === "preview" ? "Preview" : t.title.replace(/^Edit /, "")}
            </button>
          ))}
        </nav>
      ) : null}
      <div className="pilot-fields" data-anim="field">
        {page.secondary?.some((x) => x.kind === "feedback") && (
          <details>
            <summary>Optional feedback</summary>
            <div className="pilot-field">
              <label htmlFor="feedback">What made you buy today?</label>
              <textarea
                id="feedback"
                value={String(values.answer ?? "")}
                onChange={(e) => setValues({ answer: e.target.value })}
              />
              <button
                type="button"
                disabled={!values.answer || busy}
                onClick={() => void submit({ kind: "feedback", values })}
              >
                Save Feedback
              </button>
              <button
                type="button"
                onClick={(e) =>
                  e.currentTarget.closest("details")?.removeAttribute("open")
                }
              >
                Skip
              </button>
            </div>
          </details>
        )}
        {policy ? (
          <>
            <section
              className="pilot-policy-note"
              aria-label="Product policies"
            >
              <div
                className="pilot-policy-copy"
                tabIndex={0}
                role="region"
                aria-label="Policy text"
              >
                <p>{String(values.text ?? "")}</p>
                {external(String(values.url ?? "")) && (
                  <a
                    target="_blank"
                    rel="noreferrer noopener"
                    href={external(String(values.url))}
                  >
                    Open product terms
                  </a>
                )}
                <strong>{String(values.arrangement ?? "")}</strong>
                {values.arrangement === "Separate refund policy" && (
                  <>
                    <p>{String(values.refundText ?? "")}</p>
                    {external(String(values.refundUrl ?? "")) && (
                      <a
                        target="_blank"
                        rel="noreferrer noopener"
                        href={external(String(values.refundUrl))}
                      >
                        Open refund policy
                      </a>
                    )}
                  </>
                )}
                {values.arrangement === "Refunds are covered in the terms" && (
                  <p>{String(values.section ?? "")}</p>
                )}
              </div>
              <details className="pilot-policy-edit">
                <summary>Edit policies</summary>
                <div className="pilot-fields">
                  {fields
                    .filter((f) => f.type !== "checkbox")
                    .map(fieldControl)}
                </div>
              </details>
            </section>
            <details>
              <summary>Proovd Minimum Customer Protection</summary>
              {page.details?.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </details>
            {values.arrangement === "No published refund policy" && (
              <details>
                <summary>Review Sections 7 and 8</summary>
                <p>{page.notice}</p>
              </details>
            )}
            <div className="pilot-policy-links">{links}</div>
            {fields.filter((f) => f.type === "checkbox").map(fieldControl)}
          </>
        ) : (
          <>
            {page.details?.map((line, i) => (
              <p key={i}>
                {line.startsWith("data:image/jpeg;base64,") ? (
                  <img
                    className="pilot-picture"
                    alt="Submitted picture"
                    src={line}
                  />
                ) : checkoutStep ? (
                  line.split(/\r?\n/).filter(Boolean).join(" · ")
                ) : (
                  line
                )}
                {page.kind === "preview" && (
                  <button className="pilot-primary" type="button" disabled>
                    Buy
                  </button>
                )}
              </p>
            ))}
            {quoteStep && (
              <div className="pilot-contact">
                {fields.filter((f) => f.type !== "checkbox").map(fieldControl)}
              </div>
            )}
            {page.checkout && (
              <div className="pilot-seller">
                {page.checkout.seller.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
            {policies.length > 0 && (
              <>
                <p className="pilot-protection">
                  Report missing access or a major failure within 7 days of
                  payment or promised delivery, whichever is later. If
                  unresolved after 3 business days, a full refund is due.
                </p>
                <details className="pilot-checkout-policy">
                  <summary>Product terms and refund policy</summary>
                  {policies.map((line, i) => (
                    <p key={i}>{line.replace(/^#{1,6} +/gm, "")}</p>
                  ))}
                </details>
              </>
            )}
            {checkoutStep ? (
              <div className="pilot-checkout-links">{links}</div>
            ) : (
              links
            )}
            {quoteStep ? (
              fields.filter((f) => f.type === "checkbox").map(fieldControl)
            ) : page.kind === "website" ? (
              <>
                <section className="pilot-policy-note">
                  {fields.filter((f) => f.key === "main").map(fieldControl)}
                  <details
                    open={!!fields.find((f) => f.key === "others")?.value}
                  >
                    <summary>Other domains</summary>
                    {fields.filter((f) => f.key === "others").map(fieldControl)}
                  </details>
                </section>
                {fields.filter((f) => f.key === "authorized").map(fieldControl)}
              </>
            ) : page.kind === "profile" ? (
              <>
                <button type="button" onClick={() => setEditingPhoto(true)}>
                  <img
                    className="pilot-portrait"
                    width="48"
                    height="48"
                    alt=""
                    src={
                      String(values.avatar).startsWith("data:")
                        ? String(values.avatar)
                        : "/assets/avatars/avatar-" + values.avatar + ".webp"
                    }
                  />
                  Change Picture
                </button>
                {fields.filter((f) => f.key !== "avatar").map(fieldControl)}
              </>
            ) : (
              fields.map(fieldControl)
            )}
          </>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{" "}
          <button type="button" onClick={() => void load()}>
            Refresh
          </button>
        </div>
      )}
      {page.notice && page.kind !== "policies" && <p>{page.notice}</p>}
      {page.button ? (
        <button
          data-anim="cta"
          className="pilot-primary"
          disabled={!valid || busy}
          aria-busy={busy}
        >
          {busy
            ? "Saving…"
            : choosing
              ? "Continue"
              : schedule
                ? "Book Product Demo"
                : page.button}
        </button>
      ) : (
        <button type="button" onClick={() => void load()}>
          Refresh
        </button>
      )}
      {page.secondary
        ?.filter(
          (item) =>
            item.kind !== "feedback" &&
            !item.review &&
            !planTabs?.includes(item),
        )
        .map((item) => (
          <button
            type="button"
            disabled={busy}
            key={item.kind}
            onClick={() =>
              item.kind === "stop"
                ? void submit({ kind: "stop", values: {} })
                : select(item)
            }
          >
            {item.kind === "email"
              ? "Resend Code"
              : page.kind === "positioning"
                ? "Edit " + item.kind
                : item.title}
          </button>
        ))}
      {(checkProduct || initialSeller) && checking === "details" && (
        <button
          type="button"
          onClick={() => {
            setChecking("choose");
            setError("");
          }}
        >
          Change method
        </button>
      )}
      {page !== view.page && (
        <button
          type="button"
          className="pilot-back"
          onClick={() => select(view.page, true)}
        >
          ← Back
        </button>
      )}
    </form>
  );
  if (view.report && page === view.page && !page.button) {
    const dashboard = (
      <Overview report={view.report} endpoint={endpoint} name={view.name}>
        {form}
      </Overview>
    );
    return admin ? <PanelShell>{dashboard}</PanelShell> : dashboard;
  }
  if (admin) return <PanelShell>{form}</PanelShell>;
  return (
    <FlowPage
      pageId={"pilot-" + page.kind}
      key={page.kind}
      param={view.name ?? "Proovd"}
      pilotHelp={{
        title: page.title,
        body:
          page.help ??
          "Your progress is saved when you continue. You can return here from your invitation or your account.",
      }}
    >
      {form}
    </FlowPage>
  );
}

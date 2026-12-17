import { redirect, type LoaderFunctionArgs } from "react-router";

// The server resolves the owner before handing out a successor id. Legacy
// pages retain their own guards and continue to work without a pilot session.
export async function pilotRedirect({ params, request }: LoaderFunctionArgs) {
  if (params.token) {
    const token = params.token;
    if (!/^[a-zA-Z0-9_-]{32,256}$/.test(token)) return null;
    const response = await fetch("/api/draft/" + token + "/pilot/resume", {
      signal: request.signal,
      credentials: "same-origin",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const result = await response.json();
    if (result.id) return redirect("/pilot/founder/" + result.id);
    const target = "/draft/" + token + "/pilot";
    return result.draft && !new URL(request.url).pathname.startsWith(target)
      ? redirect(target)
      : null;
  }
  const url = new URL(request.url);
  if (
    params.campaignId &&
    url.pathname.replace(/\/+$/, "") === "/campaign/" + params.campaignId
  ) {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(params.campaignId))
      return null;
    const response = await fetch("/api/pilot/public/" + params.campaignId, {
      signal: request.signal,
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return null;
    const target = await response.json();
    if (
      !target.id ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(target.id)
    )
      return null;
    const query = new URLSearchParams();
    for (const key of ["ref", "order"])
      if (url.searchParams.has(key)) query.set(key, url.searchParams.get(key)!);
    return redirect(
      "/pilot/buyer/" + target.id + (query.size ? "?" + query : ""),
    );
  }
  const tail = url.pathname.replace(/\/+$/, "").split("/").at(-1)!;
  const earnings = url.pathname.replace(/\/+$/, "") === "/creator/earnings";
  const role = params.prospectId
    ? "admin"
    : params.associationId || earnings
      ? "creator"
      : "founder";
  const id =
    params.prospectId ??
    params.associationId ??
    params.campaignId ??
    (earnings ? (url.searchParams.get("campaignId") ?? "earnings") : null);
  if (
    !id ||
    (!(earnings && id === "earnings") &&
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
  )
    return null;
  const response = await fetch("/api/" + role + "/pilot/resolve/" + id, {
    signal: request.signal,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) return null;
  const destination = await response.json();
  if (!destination.id) return null;
  const section =
    tail === "home"
      ? (url.searchParams.get("chapter") ?? url.searchParams.get("entry") ?? "")
      : tail;
  const targets: Record<string, string> =
    role === "creator"
      ? { earnings: "money", close: "money", partnership: "management" }
      : {
          page: "preview",
          results: "sales",
          payouts: "sales",
          backers: "customers",
          fulfillment: "customers",
          choose: "management",
          roster: "management",
          "creator-readiness": "management",
        };
  const target = Object.hasOwn(targets, section) ? targets[section] : undefined;
  return redirect(
    "/pilot/" + role + "/" + destination.id + (target ? "?view=" + target : ""),
  );
}

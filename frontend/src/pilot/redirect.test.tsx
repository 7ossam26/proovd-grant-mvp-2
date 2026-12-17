import { afterEach, expect, it, vi } from "vitest";
import { matchRoutes, type LoaderFunctionArgs } from "react-router";
import { appRoutes } from "../routes.js";
import { pilotRedirect } from "./redirect.js";
const id = crypto.randomUUID(),
  next = crypto.randomUUID();
function open(path: string) {
  const match = matchRoutes(appRoutes, path)!.at(-1)!;
  expect(match.route.loader).toBe(pilotRedirect);
  return pilotRedirect({
    params: match.params,
    request: new Request("http://localhost" + path),
  } as LoaderFunctionArgs);
}
afterEach(() => vi.unstubAllGlobals());
it("resolves every campaign bookmark before any old component can render", async () => {
  const fetch = vi.fn(async () => Response.json({ id: next }));
  vi.stubGlobal("fetch", fetch);
  function descendants(routes: typeof appRoutes): typeof appRoutes {
    return routes.flatMap((route) => [
      route,
      ...descendants(route.children ?? []),
    ]);
  }
  const children = descendants(appRoutes);
  const all = children
    .map((r) => r.path)
    .filter((p) => p?.startsWith("campaigns/:campaignId/"));
  expect(all.length).toBeGreaterThan(30);
  for (const path of all) {
    const result = await open("/" + path!.replace(":campaignId", id));
    expect(result?.headers.get("Location")).toMatch(
      new RegExp("^/pilot/founder/" + next + "(\\?|$)"),
    );
  }
  for (const [tail, view] of Object.entries({
    "results/": "sales",
    backers: "customers",
    roster: "management",
    "home?chapter=payouts": "sales",
  })) {
    expect(
      (await open("/campaigns/" + id + "/" + tail))?.headers.get("Location"),
    ).toBe("/pilot/founder/" + next + "?view=" + view);
  }
  expect(fetch.mock.calls.length).toBe(all.length + 4);
});
it("leaves an unauthorized bookmark with its own guard and uses only the server's destination", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockImplementation(() => Promise.resolve(Response.json({ id: next }))),
  );
  const setup = "/campaigns/" + id + "/setup/voice";
  expect(await open(setup)).toBeNull();
  expect(await open(setup)).toBeNull();
  for (const [path, destination] of [
    ["/creator/earnings", "creator/" + next + "?view=money"],
    ["/creator/campaigns/" + id + "/close", "creator/" + next + "?view=money"],
    ["/admin/founders/" + id, "admin/" + next],
    [setup + "?pay=again", "founder/" + next],
    ["/draft/" + "x".repeat(43) + "/campaign-type", "founder/" + next],
  ])
    expect((await open(path))?.headers.get("Location")).toBe(
      "/pilot/" + destination,
    );
});
it("returns an unclaimed draft to the invitation without a redirect loop", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ draft: true })),
  );
  const draft = "/draft/" + "x".repeat(43);
  expect((await open(draft + "/campaign-type"))?.headers.get("Location")).toBe(
    draft + "/pilot",
  );
  expect(await open(draft + "/pilot")).toBeNull();
});
it("resolves current and historical public entry before mounting either legacy page and keeps only approved parameters", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ id: next }))
    .mockResolvedValueOnce(Response.json({ id }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", fetch);
  expect(
    (await open("/campaign/" + id + "?ref=bird&pay=1"))?.headers.get(
      "Location",
    ),
  ).toBe("/pilot/buyer/" + next + "?ref=bird");
  expect((await open("/campaign/" + id))?.headers.get("Location")).toBe(
    "/pilot/buyer/" + id,
  );
  expect(await open("/campaign/" + id)).toBeNull();
  expect(fetch.mock.calls[0][0]).toBe("/api/pilot/public/" + id);
});
it("routes authenticated preview and old entry links through the role resolver", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ id: next })),
  );
  for (const [path, view] of [
    ["page", "preview"],
    ["home?entry=backers", "customers"],
  ]) {
    expect(
      (await open("/campaigns/" + id + "/" + path))?.headers.get("Location"),
    ).toBe("/pilot/founder/" + next + "?view=" + view);
  }
});

import { vi, afterEach, it, expect } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { axe } from "jest-axe";
import userEvent from "@testing-library/user-event";
import Pilot from "./Pilot.js";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const page = {
  kind: "shop",
  title: "Paper Kite",
  hint: "Access after payment.",
  details: [
    "Export your receipts.",
    "Alex",
    "Tested",
    "Today",
    "Ask the seller.",
    "New exports",
  ],
  secondary: [
    {
      kind: "quote-entry",
      title: "Buy once for $18",
      fields: [{ key: "email", label: "Purchase email", type: "email" }],
      button: "Review Order",
      details: ["Entry"],
    },
    { kind: "quote-monthly", title: "Subscribe for $20", details: ["Plus"] },
    {
      kind: "find",
      title: "Find my purchase",
      button: "Send My Link",
      fields: [{ key: "email", label: "Purchase email", type: "email" }],
    },
  ],
};
function mount() {
  const router = createMemoryRouter(
    [{ path: "/pilot/:role/:id", element: <Pilot /> }],
    { initialEntries: ["/pilot/buyer/example"] },
  );
  return render(<RouterProvider router={router} />);
}
const good = () => Response.json({ page, revision: 1 });
it("names public controls, supports keyboard navigation and blocks an empty order", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => good()),
  );
  const { container } = mount();
  await screen.findByRole("heading", { name: "Paper Kite" });
  expect(await axe(container)).toHaveNoViolations();
  const user = userEvent.setup();
  await user.tab();
  expect(
    screen.getByRole("button", { name: "Find my purchase" }),
  ).toHaveFocus();
  await user.click(screen.getByRole("button", { name: "Buy once for $18" }));
  const review = await screen.findByRole("button", { name: "Review Order" });
  expect(
    screen.getByRole("heading", { name: "Buy once for $18" }),
  ).toHaveFocus();
  expect(review).toBeDisabled();
  await user.type(screen.getByLabelText("Purchase email"), "test@example.org");
  expect(review).toBeEnabled();
  expect(await axe(container)).toHaveNoViolations();
});
it("starts each checkout at its heading and keeps the price, cancellation and full policy available", async () => {
  const pay = {
    kind: "pay-example",
    title: "$20.00 due today",
    details: ["Plus", "Cancel through your receipt before renewal."],
    checkout: {
      seller: ["Sold by Alex"],
      policies: [
        "Product terms · https://example.org",
        "## Refunds\nFull product policy",
      ],
    },
    button: "Pay and subscribe",
    fields: [
      { key: "accept", type: "checkbox", label: "I accept the product terms." },
    ],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ page: pay, revision: 2 })),
  );
  const { container } = mount();
  expect(await screen.findByRole("heading", { name: pay.title })).toHaveFocus();
  expect(screen.getByText(/Cancel through your receipt/)).toBeVisible();
  const summary = screen.getByText("Product terms and refund policy");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(screen.getAllByText(/Report missing access/)).toHaveLength(1);
  await userEvent.click(summary);
  expect(summary.closest("details")).toHaveAttribute("open");
  expect(screen.getByText(/Full product policy/)).toBeVisible();
  expect(container.textContent).not.toContain("##");
});
it("retries a refused read and returns to the saved offer", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn(async () => good())
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  );
  mount();
  await userEvent
    .setup()
    .click(await screen.findByRole("button", { name: "Try Again" }));
  await screen.findByRole("heading", { name: "Paper Kite" });
});
it("clears approval after a policy edit and shows the applicable rules", async () => {
  const fields = [
    {
      key: "arrangement",
      label: "Refunds",
      type: "choice",
      choices: ["No published refund policy", "Separate refund policy"],
      value: "No published refund policy",
    },
    {
      key: "text",
      label: "Full product terms",
      type: "textarea",
      value: "Original",
    },
    ...["minimum", "terms", "rules"].map((key) => ({
      key,
      label: "Accept " + key,
      type: "checkbox",
    })),
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        revision: 1,
        page: {
          kind: "policies",
          title: "Review your policies",
          button: "Confirm Policies",
          fields,
          notice: "Sections 7 and 8",
        },
      }),
    ),
  );
  mount();
  const user = userEvent.setup();
  const submit = await screen.findByRole("button", {
    name: "Confirm Policies",
  });
  await user.click(screen.getByText("Review Sections 7 and 8"));
  expect(screen.getByText("Sections 7 and 8")).toBeVisible();
  for (const key of ["minimum", "terms", "rules"])
    await user.click(screen.getByLabelText("Accept " + key));
  expect(submit).toBeEnabled();
  await user.click(screen.getByText("Edit policies"));
  await user.type(screen.getByLabelText("Full product terms"), " edit");
  expect(submit).toBeDisabled();
  for (const key of ["minimum", "terms", "rules"])
    expect(screen.getByLabelText("Accept " + key)).not.toBeChecked();
  await user.click(screen.getByLabelText("Separate refund policy"));
  expect(screen.queryByText("Review Sections 7 and 8")).toBeNull();
});

it("requires renewed authority for either domain edit and keeps the correction on failure", async () => {
  const user = userEvent.setup();
  const site = {
    kind: "website",
    title: "Confirm this is your live website",
    button: "Confirm Website",
    fields: [
      {
        key: "main",
        type: "site",
        label: "Live website",
        value: "https://example.org/",
      },
      {
        key: "others",
        type: "textarea",
        label: "Other domains, one per line",
        optional: true,
      },
      { key: "authorized", type: "checkbox", label: "I own these sites" },
    ],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_: unknown, options?: RequestInit) =>
      options?.method === "POST"
        ? Response.json({ error: "Check this domain" }, { status: 422 })
        : Response.json({ revision: 1, page: site }),
    ),
  );
  mount();
  const button = await screen.findByRole("button", { name: "Confirm Website" });
  const consent = screen.getByLabelText("I own these sites");
  expect(screen.getByRole("link", { name: "Open Website" })).toHaveAttribute(
    "referrerpolicy",
    "no-referrer",
  );
  await user.click(consent);
  expect(button).toBeEnabled();
  await user.type(screen.getByLabelText("Live website"), "app");
  expect(button).toBeDisabled();
  await user.click(consent);
  await user.click(screen.getByText("Other domains"));
  const others = screen.getByLabelText("Other domains, one per line");
  await user.type(others, "store.example.org");
  expect(consent).not.toBeChecked();
  await user.click(consent);
  await user.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Check this domain",
  );
  expect(others).toHaveValue("store.example.org");
  expect(screen.getByLabelText("Live website")).toHaveValue(
    "https://example.org/app",
  );
});
it("does not offer demo verification on a real invitation", async () => {
  const router = createMemoryRouter(
    [{ path: "/draft/:token/pilot", element: <Pilot /> }],
    { initialEntries: ["/draft/fixture/pilot"] },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        revision: 1,
        page: {
          kind: "verify",
          title: "Enter your code",
          secondary: [
            {
              kind: "email",
              fields: [{ key: "email", value: "abc@example.org" }],
            },
          ],
        },
      }),
    ),
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByText("abc@example.org.")).toBeVisible();
  expect(screen.queryByText(/000000/)).toBeNull();
  expect(screen.getByRole("button", { name: /resend/i })).toBeEnabled();
});

it("changes check method without losing unsent details or sending the private link to the calendar", async () => {
  const user = userEvent.setup();
  const fields = [
    {
      key: "method",
      type: "choice",
      label: "Choose one",
      choices: ["Temporary account", "Live demo"],
    },
    {
      key: "link",
      type: "url",
      label: "Invitation",
      when: ["method", "Temporary account"],
    },
    {
      key: "slot",
      type: "choice",
      label: "Times",
      choices: ["2027-01-06T14:00:00.000Z"],
      when: ["method", "Live demo"],
    },
    {
      key: "service",
      type: "choice",
      label: "Meeting",
      choices: ["Zoom"],
      when: ["method", "Live demo"],
    },
    { key: "limits", type: "text", label: "Limits" },
  ];
  const calls = vi.fn(async () =>
    Response.json({
      page: {
        kind: "check",
        button: "Arrange Check",
        title: "How can we check your product?",
        fields,
      },
      revision: 1,
    }),
  );
  vi.stubGlobal("fetch", calls);
  mount();
  await user.click(await screen.findByLabelText("Temporary account"));
  const press = async (name: string) =>
    user.click(screen.getByRole("button", { name }));
  await press("Continue");
  await user.type(
    screen.getByLabelText("Invitation"),
    "https://example.org/secret",
  );
  await user.type(screen.getByLabelText("Limits"), "Five files");
  await press("Change method");
  await user.click(screen.getByLabelText("Live demo"));
  await press("Continue");
  expect(screen.getByLabelText("Limits")).toHaveValue("Five files");
  expect(screen.queryByLabelText("Invitation")).toBeNull();
  await press("Book Product Demo");
  expect(screen.getByRole("button", { name: "Book demo" })).toBeDisabled();
  expect(screen.getByRole("listbox", { name: "Pick a date" })).toBeVisible();
  await press("Back");
  await press("Change method");
  await user.click(screen.getByLabelText("Temporary account"));
  await press("Continue");
  expect(screen.getByLabelText("Invitation")).toHaveValue(
    "https://example.org/secret",
  );
  expect(JSON.stringify(calls.mock.calls)).not.toContain("secret");
});

it("toggles unlimited by keyboard, preserves typed units and requires a fresh promise without hidden inventory", async () => {
  const mode = "My product doesn’t use credits or usage limits";
  const sample = {
    title: "One free month",
    hint: "Plan for about 2 affiliates initially.",
    kind: "allowance",
    button: "Confirm Access",
    fields: [
      { key: "scope", type: "text", label: "Features" },
      { key: "amount", type: "textarea", label: "Units" },
      { key: "mode", choices: ["Set an allowance", mode] },
      { key: "promise", label: "I promise" },
    ],
  };
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_: unknown, options?: RequestInit) => {
      if (options?.method === "POST")
        bodies.push(JSON.parse(String(options.body)).values);
      return Response.json({ revision: 0, page: sample });
    }),
  );
  mount();
  const user = userEvent.setup();
  const go = (name: string) => screen.getByRole("button", { name });
  await screen.findByText(sample.hint);
  expect(go("Next")).toBeDisabled();
  await user.type(screen.getByLabelText("Features"), "Export");
  await user.type(screen.getByLabelText("Units"), "10 clips");
  await user.tab();
  const box = screen.getByLabelText(mode);
  expect(box).toHaveFocus();
  await user.keyboard(" ");
  expect(screen.queryByRole("textbox", { name: "Units" })).toBeNull();
  await user.keyboard(" ");
  expect(screen.getByLabelText("Units")).toHaveValue("10 clips");
  await user.click(go("Next"));
  expect(screen.getByText("10 clips")).toBeVisible();
  expect(go("Confirm Access")).toBeDisabled();
  await user.click(screen.getByLabelText("I promise"));
  await user.click(go("Edit allowance"));
  await user.click(screen.getByLabelText(mode));
  await user.click(go("Next"));
  expect(go("Confirm Access")).toBeDisabled();
  for (const name of ["Code", "Invitation", "Manual"])
    expect(screen.getByText(name)).toBeVisible();
  await user.click(screen.getByLabelText("I promise"));
  await user.click(go("Confirm Access"));
  expect(bodies).toEqual([{ mode, scope: "Export", promise: true }]);
});

it("shows only pilot billing options and flags each post-discount price before saving", async () => {
  const data = {
    kind: "plan",
    title: "Add a plan",
    button: "Save Plan",
    fields: [
      { key: "price", label: "Regular price", type: "text", value: "20" },
      {
        key: "billing",
        label: "Billing",
        type: "choice",
        choices: ["One-time", "Monthly"],
      },
      {
        key: "intro",
        label: "First month",
        type: "text",
        optional: true,
        when: ["billing", "Monthly"],
        value: "19.99",
      },
      { key: "discount", label: "Discount", type: "text", value: "0" },
      { key: "entry", label: "Entry plan", type: "checkbox", optional: true },
    ],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ page: data, revision: 1 })),
  );
  mount();
  const user = userEvent.setup();
  const save = await screen.findByRole("button", { name: "Save Plan" });
  expect(save).toBeDisabled();
  await user.click(
    screen.getByRole("button", { name: "How often it’s billed" }),
  );
  expect(screen.getAllByRole("menuitemradio")).toHaveLength(2);
  await user.click(screen.getByRole("menuitemradio", { name: "Monthly" }));
  expect(screen.getByRole("alert")).toHaveTextContent("$20");
  expect(save).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: "Entry plan" }));
  expect(save).toBeEnabled();
  await user.type(screen.getByLabelText("Discount"), "2");
  expect(screen.getByRole("alert")).toHaveTextContent("$18");
  expect(save).toBeDisabled();
});

it("keeps edits when switching between plan tabs", async () => {
  const editor = (kind: string, title: string) => ({
    kind,
    title,
    button: "Save Plan",
    fields: [{ key: "name", label: "Plan name", type: "text" }],
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        page: {
          kind: "preview",
          title: "Choose a plan",
          button: "Submit",
          secondary: [
            editor("plan", "Add a plan"),
            editor("edit-sample", "Edit Entry"),
          ],
        },
        revision: 1,
      }),
    ),
  );
  mount();
  const user = userEvent.setup();
  const entry = () => screen.findByRole("button", { name: "Entry" });
  await user.click(await entry());
  await user.type(screen.getByLabelText("Plan name"), "Starter");
  await user.click(screen.getByRole("button", { name: "Add a plan" }));
  expect(screen.getByLabelText("Plan name")).toHaveValue("");
  await user.click(await entry());
  expect(screen.getByLabelText("Plan name")).toHaveValue("Starter");
});
it("asks before tracking an incoming referral and permits skipping it", async () => {
  const calls = vi.fn(async () => good());
  vi.stubGlobal("fetch", calls);
  history.replaceState({}, "", "/?ref=sample");
  mount();
  const user = userEvent.setup();
  await screen.findByRole("button", { name: "Remember Referral" });
  await user.click(screen.getByRole("button", { name: "Skip" }));
  expect(calls).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Privacy and Tracking")).toHaveAttribute(
    "href",
    "/api/pilot/privacy",
  );
});
it("uses the shop layout for owner preview with every purchase action disabled", async () => {
  const preview = {
    ...page,
    title: "Preview campaign",
    kind: "previewShop",
    hint: page.title,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        page: { kind: "ready", title: "Ready", secondary: [preview] },
        revision: 1,
      }),
    ),
  );
  const router = createMemoryRouter(
    [{ path: "/pilot/:role/:id", element: <Pilot /> }],
    { initialEntries: ["/pilot/founder/example"] },
  );
  render(<RouterProvider router={router} />);
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("button", { name: "Preview campaign" }),
  );
  expect(
    screen.getByRole("button", { name: "Buy once for $18" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Subscribe for $20" }),
  ).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Back to campaign" }));
  expect(
    screen.getByRole("button", { name: "Preview campaign" }),
  ).toBeEnabled();
});
it("navigates the founder menu by keyboard and returns focus to the trigger", async () => {
  const report = {
    entries: [],
    clicks: [],
    dates: [],
    posts: [],
    rows: [],
    now: Date.now(),
    totals: { "Your share": 0 },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        page: { kind: "ready", title: "Ready" },
        revision: 1,
        name: "Paper Kite",
        report,
      }),
    ),
  );
  const router = createMemoryRouter(
    [{ path: "/pilot/:role/:id", element: <Pilot /> }],
    { initialEntries: ["/pilot/founder/example"] },
  );
  render(<RouterProvider router={router} />);
  const user = userEvent.setup();
  const trigger = await screen.findByRole("button", { name: "Open menu" });
  trigger.focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("dialog");
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  await user.click(trigger);
  await user.click(await screen.findByText("Customers"));
  expect(
    await screen.findByRole("heading", { name: "Customers" }),
  ).toBeVisible();
  expect(
    screen.getByText("Your first paid order will appear here."),
  ).toBeVisible();
});

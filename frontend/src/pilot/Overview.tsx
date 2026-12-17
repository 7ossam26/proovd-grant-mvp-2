import { useCallback, useRef, useState, type ReactNode } from "react";
import { AccountHead } from "../surfaces/founder/AccountHome.js";
import { PerformanceChart } from "../surfaces/founder/FounderHome.js";
import {
  axisStep,
  type Metric,
  type Range,
} from "../surfaces/founder/founder-home-data.js";
import "../surfaces/founder/founder-home.css";
export interface Report {
  avatar?: string;
  now: number;
  totals: Record<string, number>;
  entries: number[];
  clicks: number[];
  dates: string[];
  posts: { channel: string; url: string }[];
  rows?: {
    order: string;
    paid: string;
    email?: string;
    plan: string;
    status: string;
    marketing: boolean;
  }[];
  history?: string[];
  answers?: string[];
}
const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n / 100,
  );
export function Overview({
  report: r,
  endpoint,
  name,
  children,
}: {
  report: Report;
  endpoint: string;
  name?: string;
  children: ReactNode;
}) {
  const [tab, show] = useState(() => {
    const view = new URLSearchParams(location.search).get("view");
    return view &&
      ["management", ...(r.rows ? ["customers", "sales"] : ["money"])].includes(
        view,
      )
      ? view
      : "overview";
  });
  const top = useRef<HTMLDivElement>(null);
  const setTab = (value: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("view", value);
    window.history.replaceState(window.history.state, "", url);
    top.current?.scrollIntoView?.({ block: "start" });
    show(value);
  };
  const [filter, setFilter] = useState("");
  const series = useCallback(
    (metric: Metric, range: Range) => {
      const days = range === "today" ? 1 : range === "week" ? 7 : 3;
      const dates = Array.from({ length: days }, (_, i) =>
        new Date(r.now - (days - i - 1) * 86400000).toISOString().slice(0, 10),
      );
      const values = dates.map(
        (day) =>
          (metric === "sales"
            ? r.entries
            : metric === "clicks"
              ? r.clicks
              : []
          ).filter((at) => new Date(at).toISOString().startsWith(day)).length,
      );
      return {
        values,
        metric,
        slots: values.map((_, i) => i),
        labels: dates.map((d) => d.slice(5)),
        tips: values,
        step: axisStep(Math.max(...values)),
        word: metric === "views" ? "reported views" : "total " + metric,
        total: values.reduce((x, y) => x + y, 0),
      };
    },
    [r],
  );
  const rows = r.rows?.filter((row) =>
    Object.values(row).join(" ").toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <div ref={top} className="home pilot-overview">
      {endpoint.includes("/founder/") && tab !== "management" && (
        <h1 className="sr-only">{name ?? "Your campaign"} dashboard</h1>
      )}
      {endpoint.includes("/founder/") ? (
        <AccountHead
          id={endpoint.split("/").at(-1)!}
          name={name ?? "Your campaign"}
          href={"/campaign/" + endpoint.split("/").at(-1)}
          avatar={
            r.avatar
              ? r.avatar.startsWith("data:")
                ? r.avatar
                : "/assets/avatars/avatar-" + r.avatar + ".webp"
              : undefined
          }
          page={
            tab === "customers"
              ? "feedback"
              : tab === "sales"
                ? "money"
                : tab === "management"
                  ? "management"
                  : "reach"
          }
          menu={[
            { label: "Overview", page: "reach" },
            { label: "Sales", page: "money" },
            { label: "Customers", page: "feedback" },
            { label: "Management", page: "management" },
          ]}
          onPage={(key) =>
            setTab(
              key === "reach"
                ? "overview"
                : key === "money"
                  ? "sales"
                  : key === "feedback"
                    ? "customers"
                    : "management",
            )
          }
        />
      ) : (
        <header>
          <h1>
            {r.avatar && (
              <img
                className="pilot-portrait"
                width={44}
                height={44}
                alt=""
                src={
                  r.avatar.startsWith("data:")
                    ? r.avatar
                    : "/assets/avatars/avatar-" + r.avatar + ".webp"
                }
              />
            )}
            {name}
          </h1>
          <nav aria-label="Campaign">
            {Object.entries({
              overview: "Overview",
              ...(r.rows
                ? { sales: "Sales", customers: "Customers" }
                : { money: "Money made" }),
              management: "Management",
            }).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </nav>
        </header>
      )}
      {tab === "overview" && (
        <div className="pilot-grid">
          <aside>
            <div className="pilot-posts">
              <h2>Active posts</h2>
              {r.posts.length ? (
                r.posts.map((post) => (
                  <a
                    key={post.url}
                    href={post.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {post.channel} ↗
                  </a>
                ))
              ) : (
                <p>Approved live links will appear here.</p>
              )}
            </div>
            <div className="pilot-dates">
              {r.dates.map((d) => (
                <p key={d}>{d}</p>
              ))}
            </div>
          </aside>
          <PerformanceChart
            includeViews={false}
            title="Performance"
            seriesOf={series}
          />
          <section>
            <h2>{r.rows ? "Sales" : "Money made"}</h2>
            {Object.entries(r.totals).map(([key, n]) => (
              <p key={key}>
                {key} <strong>{usd(n)}</strong>
              </p>
            ))}
            <button onClick={() => setTab("management")}>
              Manage campaign
            </button>
          </section>
        </div>
      )}
      {tab === "sales" && (
        <section>
          <h2>Sales</h2>
          {r.history?.length ? (
            r.history.map((line, i) => <p key={i}>{line}</p>)
          ) : (
            <p>Your first paid order will appear here.</p>
          )}
        </section>
      )}
      {tab === "customers" && (
        <section>
          <h2>Customers</h2>
          <a href={endpoint + "/customers.csv"}>Download CSV</a>
          <input
            aria-label="Search customers"
            placeholder="Search customers"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {rows?.length ? (
            rows.map((row) => (
              <p key={row.order}>
                <strong>{row.plan}</strong> · {row.paid.slice(0, 10)} ·{" "}
                {row.status} · {row.email ?? "Email hidden"} · {row.order}
              </p>
            ))
          ) : (
            <p>
              {filter
                ? "No matching customers."
                : "Your first paid order will appear here."}
            </p>
          )}
          <h2>What customers asked for</h2>
          {r.answers?.length ? (
            r.answers.map((text, i) => <p key={i}>{text}</p>)
          ) : (
            <p>Feedback will appear here when a customer answers.</p>
          )}
        </section>
      )}
      {(tab === "management" || tab === "money") && (
        <div className="pilot-management">{children}</div>
      )}
    </div>
  );
}

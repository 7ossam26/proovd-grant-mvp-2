import { useRef, useState, useEffect, type ReactNode } from "react";
import { HomeHead } from "./FounderHomeHead.js";
import { FounderHomeMenu } from "./FounderHomeMenu.js";
import {
  FOUNDER_KIT,
  HomeKitProvider,
  type MenuPage,
  type HomeKit,
} from "./home-kit.js";
import { initialPicture } from "../../lib/initialPicture.js";
import {
  acknowledgeHomeDelivery,
  fetchCampaignHome,
  fetchFounderDashboard,
  type CampaignHomeView,
  type FounderDashboardView,
} from "./api.js";
import { SurfaceLoading } from "../../features/public/states.js";
import "./founder-home.css";
import "./account-home.css";

export function AccountHead({
  id,
  name,
  avatar,
  page,
  menu,
  onPage,
  href,
}: {
  id: string;
  name: string;
  avatar?: string | undefined;
  page: MenuPage;
  menu: HomeKit["menu"];
  onPage: (page: MenuPage) => void;
  href: string;
}) {
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <HomeKitProvider
      value={{
        ...FOUNDER_KIT,
        menu,
        head: null,
        publicPage: href,
        avatar: avatar || initialPicture(name),
      }}
    >
      <div className="account-head">
        <HomeHead
          campaignId={id}
          shopName={name}
          menuButton={toggle}
          menuOpen={open}
          onOpenMenu={() => setOpen(true)}
        />
        <FounderHomeMenu
          open={open}
          page={page}
          onClosed={() => setOpen(false)}
          returnFocusTo={toggle}
          onPage={onPage}
        />
      </div>
    </HomeKitProvider>
  );
}

type Legacy = { dashboard: FounderDashboardView; home: CampaignHomeView };
export function AccountHome({
  campaignId,
  chapter,
  onSignOut,
}: {
  campaignId: string;
  chapter: string;
  onSignOut: () => void;
}) {
  const [data, setData] = useState<Legacy>();
  const [error, fail] = useState(false);
  const [reload, retry] = useState(0);
  const [page, setPage] = useState<MenuPage>(
    ["results", "payouts", "after"].includes(chapter)
      ? "money"
      : chapter === "backers"
        ? "feedback"
        : "reach",
  );
  const [ack, setAck] = useState(false);
  useEffect(() => {
    let live = true;
    fail(false);
    void Promise.all([
      fetchFounderDashboard(campaignId),
      fetchCampaignHome(campaignId),
    ])
      .then(([{ dashboard }, { home }]) => {
        if (
          live &&
          dashboard.campaignId === campaignId &&
          home.campaignId === campaignId
        )
          setData({ dashboard, home });
        else if (live) fail(true);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [campaignId, reload]);
  useEffect(() => {
    if (!data) return;
    void acknowledgeHomeDelivery(campaignId, data.home.glance.deliveryId).then(
      () => setAck(false),
      () => setAck(true),
    );
  }, [campaignId, data]);
  if (error)
    return (
      <main className="surface-state">
        <h1>Your dashboard could not be opened</h1>
        <button onClick={() => retry(reload + 1)}>Try again</button>
      </main>
    );
  if (!data)
    return <SurfaceLoading subject="your dashboard" reference={campaignId} />;
  const { home, dashboard } = data;
  const root = "/campaigns/" + encodeURIComponent(campaignId);
  const name = dashboard.title || "Your campaign";
  const content: Partial<Record<MenuPage, ReactNode>> = {
    reach: (
      <>
        <section>
          <h2>Active preorders</h2>
          <strong>{home.glance.activePreorderCount}</strong>
          <p>{home.glance.notYetChargedNotice}</p>
        </section>
        <section>
          <h2>Campaign</h2>
          <p>{dashboard.status.replaceAll("_", " ")}</p>
          {home.glance.closesAt && (
            <p>Closes {new Date(home.glance.closesAt).toLocaleDateString()}</p>
          )}
        </section>
        <section>
          <h2>Creators</h2>
          <strong>{home.glance.activeCreators ?? "Pending"}</strong>
          <a href={root + "/roster"}>View creators</a>
        </section>
      </>
    ),
    money: (
      <section>
        <h2>Results</h2>
        {home.explore.sections.length ? (
          home.explore.sections.map((item) => (
            <div key={item.key}>
              <h3>{item.title}</h3>
              <p>{item.awaiting || item.definition}</p>
              {Object.entries(item.data ?? {}).map(([key, v]) =>
                typeof v === "number" || typeof v === "string" ? (
                  <p key={key}>
                    {key} · {String(v)}
                  </p>
                ) : null,
              )}
            </div>
          ))
        ) : (
          <p>Results will appear here when available.</p>
        )}
      </section>
    ),
    feedback: (
      <section>
        <h2>Backers</h2>
        <strong>{home.glance.counts.uniqueActiveBackers}</strong>
        <p>{home.glance.counts.canceledCount} canceled</p>
      </section>
    ),
    management: (
      <section>
        <h2>Management</h2>
        <a href={root + "/page"}>Campaign page</a>
        <button onClick={onSignOut}>Sign out</button>
      </section>
    ),
  };
  return (
    <main className="home account-home" aria-label="Founder dashboard">
      <h1 className="sr-only">{name} dashboard</h1>
      <AccountHead
        id={campaignId}
        name={name}
        href={
          dashboard.status === "live"
            ? "/campaign/" + campaignId
            : root + "/page"
        }
        menu={[
          { page: "reach", label: "Overview" },
          { page: "money", label: "Results" },
          { page: "feedback", label: "Backers" },
          { page: "management", label: "Management" },
        ]}
        page={page}
        onPage={setPage}
      />
      {home.act.state === "action" &&
        /^\/(?!\/)/.test(home.act.action.href) && (
          <p>
            <a href={home.act.action.href}>{home.act.action.label}</a>
          </p>
        )}
      <div className="account-cards">{content[page]}</div>
      {ack && <p role="status">Your latest visit couldn’t be saved.</p>}
    </main>
  );
}

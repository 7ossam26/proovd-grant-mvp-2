/**
 * The Admin Founders panel — Spec §7, §9, §10, §26.1, §26.2.
 *
 * ── The reference is the whole page, so it renders as the whole page ────────
 * `ProovdAdminFounder.html` authors its own `main.admin-shell` with its own
 * `header.topbar`. It is not a screen that sits inside another shell, and
 * mounting it inside `AdminLayout` would put two topbars and two wordmarks on
 * screen and let `AdminLayout`'s `.topbar` rules fight the reference's.
 *
 * So this panel is routed OUTSIDE `AdminLayout`, and its dedicated reference
 * stylesheet is loaded with it, including its seven `:root` token blocks. The
 * frame itself — stylesheet, top bar, section tabs, sign-out — is `PanelShell`,
 * shared with the Affiliates panel since 2026-11-16.
 *
 * ── Nothing here is mock data ───────────────────────────────────────────────
 * Every founder, every field and every state comes from `/api/admin/founders/*`
 * — the same routes, guards and freshness gates the server has always had. The
 * reference's own Maya Hassan and Sarah Chen are gone; what renders is whatever
 * is actually in the database.
 */

import { useCallback } from 'react';
import { useNavigate, useParams } from 'react-router';
import { PanelShell } from '../PanelShell.js';
import { Directory } from './Directory.js';
import { Workspace } from './Workspace.js';

export function FoundersPanel() {
  const { prospectId } = useParams();
  const navigate = useNavigate();

  const openFounder = useCallback(
    (id: string) => navigate(`/admin/founders/${encodeURIComponent(id)}`),
    [navigate],
  );
  const backToDirectory = useCallback(() => navigate('/admin/founders'), [navigate]);

  return (
    <PanelShell search>
      {prospectId ? (
        <Workspace prospectId={prospectId} onBack={backToDirectory} />
      ) : (
        <Directory onOpenFounder={openFounder} />
      )}
    </PanelShell>
  );
}

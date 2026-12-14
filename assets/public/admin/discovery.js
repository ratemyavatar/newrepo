const DISCOVERY_STATUSES = [
  ["pending", "Waiting for review", "warn"],
  ["approved", "Approved", "ok"],
  ["denied", "Denied", "danger"],
  ["withdrawn", "Withdrawn", ""],
];
const discoveryState = { status: "pending", offset: 0, limit: 50 };
const discoveryStatus = (key) => DISCOVERY_STATUSES.find(([name]) => name === key) ?? [key, key, ""];
const discoveryAsset = (g, kind) => {
  const hash = kind === "splash" ? g.discovery_splash : g.banner;
  if (!hash) return null;
  return kind === "splash" ? `/discovery-splashes/${g.id}/${hash}.png?size=512` : `/banners/${g.id}/${hash}.png?size=512`;
};
const GUILD_LOCALES = { "en-US": "English (US)", "en-GB": "English (UK)", de: "German", fr: "French", "es-ES": "Spanish", "pt-BR": "Portuguese (Brazil)", ru: "Russian", ja: "Japanese", ko: "Korean", "zh-CN": "Chinese" };

async function renderDiscoveryApplications(view) {
  mount(
    view,
    html`
      <div class="page-head">
        <div>
          <h1>Discovery applications</h1>
          <p class="muted">
            Servers whose owners picked Discoverable in Server Settings &gt; Access. A server only shows up in Discovery after
            it's approved here, and its owner gets a message from the official account either way.
          </p>
        </div>
      </div>
      <div class="row" id="discovery-tabs" style="margin-bottom: 12px"></div>
      <div id="discovery-results"><div class="spinner">Loading…</div></div>
    `,
  );

  const load = async () => {
    const params = new URLSearchParams({ status: discoveryState.status, limit: discoveryState.limit, offset: discoveryState.offset });
    const { applications, total, counts } = await api(`/admin/discovery?${params}`);
    const tabs = $("#discovery-tabs");
    const results = $("#discovery-results");
    if (!results) return;
    syncDiscoveryCount(counts.pending);
    mount(
      tabs,
      [...DISCOVERY_STATUSES, ["all", "All"]].map(
        ([key, label]) =>
          html`<button class="btn small ${discoveryState.status === key ? "primary" : ""}" type="button" data-status="${key}">
            ${label}${key !== "all" ? html` <span class="muted" style="${discoveryState.status === key ? "color:inherit" : ""}">${fmtNumber(counts[key])}</span>` : ""}
          </button>`,
      ),
    );
    mount(
      results,
      applications.length
        ? html`<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Server</th>
                    <th class="hide-sm">Owner</th>
                    <th class="hide-sm">Category</th>
                    <th class="hide-sm">Members</th>
                    <th class="hide-sm">Applied</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${applications.map(
                    (a) => html`<tr data-id="${a.guild.id}">
                      <td><div class="ident">${guildIcon(a.guild)}<div><strong>${a.guild.name}</strong><span class="muted">${a.guild.description || "No description"}</span></div></div></td>
                      <td class="hide-sm">${a.owner ? html`<div class="ident">${avatar(a.owner)}<span>${userName(a.owner)}</span></div>` : "—"}</td>
                      <td class="hide-sm">${a.primary_category?.name ?? "—"}</td>
                      <td class="hide-sm num">${fmtNumber(a.guild.member_count)}</td>
                      <td class="hide-sm">${fmtDate(a.requested_at)}</td>
                      <td><span class="badge ${discoveryStatus(a.status)[2]}">${discoveryStatus(a.status)[1]}</span></td>
                    </tr>`,
                  )}
                </tbody>
              </table>
            </div>
            ${pager(total, discoveryState)}`
        : emptyCard(
            discoveryState.status === "pending"
              ? "No servers are waiting for review. When an owner picks Discoverable in Server Settings > Access, their application shows up here."
              : "No applications have this status.",
            discoveryState.status === "pending" ? "Show all applications" : "Show pending",
          ),
    );
    $("[data-empty-action]", results)?.addEventListener("click", () => {
      discoveryState.status = discoveryState.status === "pending" ? "all" : "pending";
      discoveryState.offset = 0;
      load();
    });
    for (const btn of $$("[data-status]", tabs))
      btn.addEventListener("click", () => {
        discoveryState.status = btn.dataset.status;
        discoveryState.offset = 0;
        load();
      });
    for (const row of $$("tbody tr", results))
      onRowOpen(row, () => openDiscoveryApplication(applications.find((a) => a.guild.id === row.dataset.id), load));
    bindPager(results, total, discoveryState, load);
  };
  await load();
}

function openDiscoveryApplication(a, reload) {
  const access = state.overview.access;
  const g = a.guild;
  const [, statusLabel, statusTone] = discoveryStatus(a.status);
  const art = discoveryAsset(g, "splash") ?? discoveryAsset(g, "banner");
  const body = openDrawer(
    "Discovery application",
    html`
      <div class="record-head">
        <h2 class="record-title">${g.name}</h2>
        <p class="record-via muted">Via Server Settings &gt; Access · ${fmtDate(a.requested_at)}</p>
        ${a.status !== "pending" ? html`<p class="record-archived">This application is ${statusLabel.toLowerCase()}${a.reviewed_at ? ` (${fmtDate(a.reviewed_at)})` : ""}.</p>` : ""}
      </div>

      <div class="card ticket-props" data-pane="left">
        <div class="prop"><span class="prop-label">Status</span><span class="prop-value"><span class="badge ${statusTone}"><span class="dot"></span>${statusLabel}</span></span></div>
        <div class="prop"><span class="prop-label">Requester</span><span class="prop-value">${a.requested_by ? html`<span class="ident">${avatar(a.requested_by)}<span>${userName(a.requested_by)}</span></span>` : "—"}</span></div>
        <div class="prop"><span class="prop-label">Assignee</span><span class="prop-value">${a.reviewed_by ? userName(a.reviewed_by) : html`<span class="muted">Unassigned</span>`}</span></div>
        <div class="prop"><span class="prop-label">Category</span><span class="prop-value">${a.primary_category?.name ?? html`<span class="muted">None picked</span>`}</span></div>
        ${a.categories.length ? html`<div class="prop"><span class="prop-label">Subcategories</span><span class="prop-value">${a.categories.map((c) => c.name).join(", ")}</span></div>` : ""}
        <div class="prop"><span class="prop-label">Language</span><span class="prop-value">${GUILD_LOCALES[g.preferred_locale] ?? g.preferred_locale ?? "—"}</span></div>
        <div class="prop"><span class="prop-label">Tags</span><span class="prop-value zen-chips">${a.keywords.length ? a.keywords.map((k) => html`<span class="zen-chip">${k}</span>`) : html`<span class="muted">No tags</span>`}</span></div>
      </div>

      <div class="card stack ticket-bubble">
        <div class="row" style="justify-content:space-between">
          <h3 style="margin:0">How it will look in Discovery</h3>
          ${g.listed ? html`<span class="badge ok">Listed</span>` : html`<span class="badge">Not listed</span>`}
        </div>
        <div class="discovery-preview">
          <div class="discovery-preview-art" ${art ? raw(`style="background-image:url('${art}')"`) : ""}></div>
          <div class="discovery-preview-icon">${guildIcon(g, "large")}</div>
          <div class="discovery-preview-body">
            <strong>${g.name}</strong>
            <p>${g.description || html`<span class="muted">No description</span>`}</p>
            <span class="muted"><span class="dot" style="color:var(--ok);display:inline-block"></span> ${fmtNumber(g.online_count)} Online · ${plural(g.member_count, "Member")}</span>
          </div>
        </div>
        ${a.about ? html`<div><h4>About</h4><p style="white-space:pre-wrap;margin:4px 0 0">${a.about}</p></div>` : ""}
        ${a.reasons_to_join.length ? html`<div><h4>Reasons to join</h4><ul style="margin:4px 0 0;padding-left:18px">${a.reasons_to_join.map((r) => html`<li>${r.emoji_name ?? ""} ${r.reason}</li>`)}</ul></div>` : ""}
        ${a.social_links.length ? html`<div><h4>Links</h4>${a.social_links.map((l) => html`<div><a href="${l}" target="_blank" rel="noopener noreferrer">${l}</a></div>`)}</div>` : ""}
      </div>

      ${
        a.reviewed_at
          ? html`<div class="card internal-note">
              <div class="note-head"><strong>${a.reviewed_by ? userName(a.reviewed_by) : "Staff"}</strong><span class="note-pill">Internal</span><span class="muted">${fmtDate(a.reviewed_at)}</span></div>
              <p style="margin:0;white-space:pre-wrap">${statusLabel}${a.note ? `: ${a.note}` : ""}</p>
            </div>`
          : ""
      }

      <div class="zenbar-head" data-pane="right">${state.overview.instance.name} Zenbar</div>
      <details class="card zen-card" open data-pane="right">
        <summary>Server Info</summary>
        <div class="zen-user">${guildIcon(g)}<div><strong>${g.name}</strong><span class="muted">${plural(g.member_count, "member")}</span></div></div>
        <div class="zen-field"><span class="zen-label">Server ID</span><span class="zen-value"><code>${g.id}</code></span></div>
        <div class="zen-field"><span class="zen-label">Server Since</span><span class="zen-value">${fmtDate(snowflakeDate(g.id))}</span></div>
        <div class="zen-field"><span class="zen-label">Owner</span><span class="zen-value">${a.owner ? userName(a.owner) : "—"}</span></div>
        <div class="zen-field"><span class="zen-label">Verification Level</span><span class="zen-value">${["None", "Low", "Medium", "High", "Highest"][g.verification_level] ?? g.verification_level}</span></div>
        <div class="zen-field"><span class="zen-label">Rules Channel</span><span class="zen-value">${g.rules_channel_id ? "Set" : html`<span class="zen-unverified">Missing</span>`}</span></div>
        <div class="zen-field"><span class="zen-label">Server Features</span><span class="zen-value zen-chips">${g.features.filter((f) => ["COMMUNITY", "DISCOVERABLE", "NEWS", "PARTNERED", "VERIFIED", "WELCOME_SCREEN_ENABLED", "GUILD_ONBOARDING"].includes(f)).map((f) => html`<span class="zen-chip">${f}</span>`)}</span></div>
        ${g.nsfw_level ? html`<div class="zen-field"><span class="zen-label">Smite Labels</span><span class="zen-value zen-chips"><span class="zen-chip smite">AGE_RESTRICTED</span></span></div>` : ""}
        <div class="stack" style="gap:8px;margin-top:10px">
          ${access.guilds ? html`<button class="btn block" type="button" data-open-guild="${g.id}">Open server</button>` : ""}
          ${a.owner && access.users ? html`<button class="btn block" type="button" data-open-user="${a.owner.id}">Open owner</button>` : ""}
        </div>
      </details>

      ${
        a.status === "withdrawn"
          ? ""
          : html`<form id="discovery-decision" class="card stack" data-pane="right">
              <h3>${a.status === "pending" ? "Review" : a.status === "approved" ? "Remove from Discovery" : "Change the decision"}</h3>
              <label>Message to the owner<span class="hint">Sent from the official account with the decision. Leave empty to send the standard message.</span><textarea name="note" maxlength="1000"></textarea></label>
              <label class="toggle"><input type="checkbox" name="notify" checked /><span>Message the owner</span></label>
              <div class="form-actions">
                ${a.status !== "denied" ? html`<button class="btn danger" type="submit" value="deny">${a.status === "approved" ? "Remove listing" : "Deny"}</button>` : ""}
                ${a.status !== "approved" ? html`<button class="btn primary" type="submit" value="approve">Approve</button>` : ""}
              </div>
            </form>`
      }
    `,
  );
  if (!body) return;
  for (const btn of $$("[data-open-guild]", body)) btn.addEventListener("click", () => openGuild(btn.dataset.openGuild, reload));
  for (const btn of $$("[data-open-user]", body)) btn.addEventListener("click", () => openUser(btn.dataset.openUser, reload));
  $("#discovery-decision", body)?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const action = event.submitter?.value ?? "approve";
    if (action === "deny" && !(await confirmDialog({ title: a.status === "approved" ? `Remove ${g.name} from Discovery?` : `Deny ${g.name}?`, message: "It stops showing in Discovery. The owner can apply again later.", confirm: a.status === "approved" ? "Remove listing" : "Deny" })))
      return;
    const next = await act(
      event.submitter,
      () => api(`/admin/discovery/${g.id}`, { method: "POST", body: { action, note: form.note.value, notify: form.notify.checked } }),
      action === "approve" ? `${g.name} is now listed on Discovery` : `${g.name} was ${a.status === "approved" ? "removed from" : "denied for"} Discovery`,
    );
    if (next) {
      reload?.();
      refreshDiscoveryCount();
      openDiscoveryApplication(next, reload);
    }
  });
}

function syncDiscoveryCount(pending) {
  const link = $('#nav a[data-tab="discovery"]');
  if (!link) return;
  mount(link, html`Discovery applications${pending ? html`<span class="nav-count">${fmtNumber(pending)}</span>` : ""}`);
}

async function refreshDiscoveryCount() {
  if (!state.overview?.access?.guilds) return;
  const data = await api("/admin/discovery?status=pending&limit=1").catch(() => null);
  if (data) syncDiscoveryCount(data.counts.pending);
}

TABS.discovery = renderDiscoveryApplications;

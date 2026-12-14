const handleState = { q: "", offset: 0, limit: 50 };
const HANDLE_SOURCES = { claim: "Claimed", purchase: "Bought", swap: "Swapped", grant: "Given by staff" };
const HANDLE_TRADE_STATUSES = { pending: ["Waiting", "warn"], completed: ["Done", "ok"], declined: ["Declined", "danger"], cancelled: ["Cancelled", ""], expired: ["No longer possible", ""] };
const coinIcon = (id) => (id ? html`<img src="/assets/crypto/${id}.svg" alt="" width="18" height="18" style="vertical-align:middle;border-radius:50%" />` : "");
const handlePrice = (amount, currency, usd) => html`${coinIcon(currency)} ${amount} ${String(currency ?? "").toUpperCase()}${usd ? html` <span class="muted">($${usd})</span>` : ""}`;

async function renderHandles(view) {
  mount(
    view,
    html`
      <div class="page-head">
        <div>
          <h1>Handles</h1>
          <p class="muted">
            Handles people claimed, bought or swapped from User Settings &gt; Handles. The handle someone uses is their username. Sales are paid straight to the seller's wallet,
            and the handle moves once the seller confirms the payment. Take back a handle to free it, or give one to someone. The owner gets a message from the official account.
            The claim limit and reserved names are under Site settings &gt; handles.
          </p>
        </div>
      </div>
      <form class="row" id="handle-search" style="margin-bottom: 12px">
        <input name="q" type="search" placeholder="Search handles" value="${handleState.q}" />
        <button class="btn" type="submit">Search</button>
        <button class="btn primary" type="button" id="handle-give">Give a handle</button>
      </form>
      <div id="handle-results"><div class="spinner">Loading…</div></div>
      <h2 style="margin-top: 24px">Latest trades</h2>
      <div id="handle-trades"></div>
    `,
  );
  const load = async () => {
    const params = new URLSearchParams({ q: handleState.q, limit: handleState.limit, offset: handleState.offset });
    const { handles, total, trades } = await api(`/admin/handles?${params}`);
    const results = $("#handle-results");
    if (!results) return;
    mount(
      results,
      handles.length
        ? html`<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Handle</th>
                    <th class="hide-sm">Owner</th>
                    <th class="hide-sm">How</th>
                    <th>For sale</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${handles.map(
                    (h) => html`<tr>
                      <td><strong>@${h.name}</strong>${h.active ? html` <span class="badge ok">In use</span>` : ""}</td>
                      <td class="hide-sm"><div class="ident">${avatar(h.owner)}<span>${userName(h.owner)}</span></div></td>
                      <td class="hide-sm">${HANDLE_SOURCES[h.source] ?? h.source} · ${fmtDate(h.acquired_at)}</td>
                      <td>${h.listing ? handlePrice(h.listing.price, h.listing.currency, h.listing.usd) : html`<span class="muted">No</span>`}</td>
                      <td><button class="btn small danger" type="button" data-take="${h.name}">Take back</button></td>
                    </tr>`,
                  )}
                </tbody>
              </table>
            </div>
            ${pager(total, handleState)}`
        : emptyCard(handleState.q ? "No handles match." : "Nobody has claimed a handle yet."),
    );
    mount(
      $("#handle-trades"),
      trades.length
        ? html`<div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Trade</th>
                  <th class="hide-sm">Price</th>
                  <th class="hide-sm">When</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${trades.map(
                  (t) => html`<tr>
                    <td>
                      ${userName(t.buyer)} ${t.kind === "swap" ? html`offered <strong>@${t.offered_handle}</strong> for` : "bought"} <strong>@${t.handle}</strong> from ${userName(t.seller)}
                    </td>
                    <td class="hide-sm">
                      ${t.kind === "purchase" ? handlePrice(t.amount, t.currency, t.usd) : html`<span class="muted">Swap</span>`}${t.tx_url ? html` · <a href="${t.tx_url}" target="_blank" rel="noopener noreferrer">Transaction</a>` : ""}
                    </td>
                    <td class="hide-sm">${fmtDate(t.created_at)}</td>
                    <td><span class="badge ${HANDLE_TRADE_STATUSES[t.status]?.[1] ?? ""}">${HANDLE_TRADE_STATUSES[t.status]?.[0] ?? t.status}</span></td>
                  </tr>`,
                )}
              </tbody>
            </table>
          </div>`
        : emptyCard("No trades yet."),
    );
    for (const btn of $$("[data-take]", results))
      btn.addEventListener("click", async () => {
        const name = btn.dataset.take;
        if (
          !(await confirmDialog({
            title: `Take back @${name}?`,
            message: "It's freed for anyone to claim. If the owner uses it as their username, they go back to their old one.",
            confirm: "Take back",
          }))
        )
          return;
        if (await act(btn, () => api(`/admin/handles/${encodeURIComponent(name)}`, { method: "POST", body: { action: "take" } }).then(() => true), `@${name} was taken back`)) load();
      });
    bindPager(results, total, handleState, load);
  };
  $("#handle-search").addEventListener("submit", (event) => {
    event.preventDefault();
    handleState.q = event.currentTarget.q.value.trim();
    handleState.offset = 0;
    load();
  });
  $("#handle-give").addEventListener("click", () => {
    const body = openDrawer(
      "Give a handle",
      html`<form id="handle-give-form" class="card stack">
        <label>Handle<input name="handle" required maxlength="32" placeholder="cool.name" /></label>
        <label>User ID<span class="hint">The account that gets it. If someone else owns it, it moves to this account.</span><input name="user_id" required inputmode="numeric" /></label>
        <div class="form-actions"><button class="btn primary" type="submit">Give handle</button></div>
      </form>`,
    );
    $("#handle-give-form", body)?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const name = form.handle.value.trim().replace(/^@/, "").toLowerCase();
      const done = await act(
        event.submitter,
        () => api(`/admin/handles/${encodeURIComponent(name)}`, { method: "POST", body: { action: "give", user_id: form.user_id.value.trim() } }).then(() => true),
        `@${name} was given away`,
      );
      if (done) {
        form.reset();
        load();
      }
    });
  });
  await load();
}

TABS.handles = renderHandles;

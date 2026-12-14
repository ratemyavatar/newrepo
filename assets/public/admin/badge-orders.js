const BADGE_ORDER_STATUSES = [
  ["pending", "Waiting for review", "warn"],
  ["approved", "Approved", "ok"],
  ["rejected", "Rejected", "danger"],
];
const badgeOrderState = { status: "pending", offset: 0, limit: 50 };
const badgeOrderStatus = (key) => BADGE_ORDER_STATUSES.find(([name]) => name === key) ?? [key, key, ""];
const badgeOrderIcon = (o, size = 22) => html`<img src="/badge-icons/${o.icon}.png" alt="" width="${size}" height="${size}" style="object-fit:contain;vertical-align:middle" />`;

async function renderBadgeOrders(view) {
  mount(
    view,
    html`
      <div class="page-head">
        <div>
          <h1>Badge orders</h1>
          <p class="muted">
            Custom badges people bought with SOL from the Custom Badge tab in the Shop or Buy a Custom Badge in their account menu. Check that the payment reached the
            address, then approve the order: the badge is made and goes straight onto the buyer's profile. The buyer gets a message
            from the official account either way. The price, address and who gets order messages are under Site settings &gt; badgeStore.
          </p>
        </div>
      </div>
      <div class="row" id="badge-order-tabs" style="margin-bottom: 12px"></div>
      <div id="badge-order-results"><div class="spinner">Loading…</div></div>
    `,
  );

  const load = async () => {
    const params = new URLSearchParams({ status: badgeOrderState.status, limit: badgeOrderState.limit, offset: badgeOrderState.offset });
    const { orders, total, counts } = await api(`/admin/badge-orders?${params}`);
    const tabs = $("#badge-order-tabs");
    const results = $("#badge-order-results");
    if (!results) return;
    syncBadgeOrderCount(counts.pending);
    mount(
      tabs,
      [...BADGE_ORDER_STATUSES, ["all", "All"]].map(
        ([key, label]) =>
          html`<button class="btn small ${badgeOrderState.status === key ? "primary" : ""}" type="button" data-status="${key}">
            ${label}${key !== "all" ? html` <span class="muted" style="${badgeOrderState.status === key ? "color:inherit" : ""}">${fmtNumber(counts[key])}</span>` : ""}
          </button>`,
      ),
    );
    mount(
      results,
      orders.length
        ? html`<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Badge</th>
                    <th class="hide-sm">Buyer</th>
                    <th class="hide-sm">Amount</th>
                    <th class="hide-sm">Ordered</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${orders.map(
                    (o) => html`<tr data-id="${o.id}">
                      <td><div class="ident">${badgeOrderIcon(o)}<strong>${o.description}</strong></div></td>
                      <td class="hide-sm"><div class="ident">${avatar(o.user)}<span>${userName(o.user)}</span></div></td>
                      <td class="hide-sm num">${o.amount_sol} SOL${o.amount_usd ? ` ($${o.amount_usd})` : ""}</td>
                      <td class="hide-sm">${fmtDate(o.created_at)}</td>
                      <td><span class="badge ${badgeOrderStatus(o.status)[2]}">${badgeOrderStatus(o.status)[1]}</span></td>
                    </tr>`,
                  )}
                </tbody>
              </table>
            </div>
            ${pager(total, badgeOrderState)}`
        : emptyCard(
            badgeOrderState.status === "pending" ? "No badge orders are waiting for review." : "No orders have this status.",
            badgeOrderState.status === "pending" ? "Show all orders" : "Show pending",
          ),
    );
    $("[data-empty-action]", results)?.addEventListener("click", () => {
      badgeOrderState.status = badgeOrderState.status === "pending" ? "all" : "pending";
      badgeOrderState.offset = 0;
      load();
    });
    for (const btn of $$("[data-status]", tabs))
      btn.addEventListener("click", () => {
        badgeOrderState.status = btn.dataset.status;
        badgeOrderState.offset = 0;
        load();
      });
    for (const row of $$("tbody tr", results)) onRowOpen(row, () => openBadgeOrder(orders.find((o) => o.id === row.dataset.id), load));
    bindPager(results, total, badgeOrderState, load);
  };
  await load();
}

function openBadgeOrder(o, reload) {
  const [, statusLabel, statusTone] = badgeOrderStatus(o.status);
  const explorer = o.tx_signature ? `https://solscan.io/tx/${o.tx_signature}` : `https://solscan.io/account/${o.address}`;
  const body = openDrawer(
    "Badge order",
    html`
      <div class="record-head">
        <h2 class="record-title">${o.description}</h2>
        <p class="record-via muted">Via Buy a Custom Badge · ${fmtDate(o.created_at)}</p>
        ${o.status !== "pending" ? html`<p class="record-archived">This order was ${statusLabel.toLowerCase()}${o.reviewed_at ? ` (${fmtDate(o.reviewed_at)})` : ""}${o.reviewed_by ? ` by ${userName(o.reviewed_by)}` : ""}.</p>` : ""}
      </div>

      <div class="card ticket-props">
        <div class="prop"><span class="prop-label">Status</span><span class="prop-value"><span class="badge ${statusTone}"><span class="dot"></span>${statusLabel}</span></span></div>
        <div class="prop"><span class="prop-label">Buyer</span><span class="prop-value"><span class="ident">${avatar(o.user)}<span>${userName(o.user)}</span></span></span></div>
        <div class="prop"><span class="prop-label">Badge</span><span class="prop-value"><span class="ident">${badgeOrderIcon(o, 32)}<span>${o.description}</span></span></span></div>
        <div class="prop"><span class="prop-label">Amount</span><span class="prop-value">${o.amount_sol} SOL${o.amount_usd ? ` ($${o.amount_usd})` : ""}</span></div>
        <div class="prop"><span class="prop-label">Paid to</span><span class="prop-value"><code style="word-break:break-all">${o.address}</code></span></div>
        <div class="prop"><span class="prop-label">Transaction</span><span class="prop-value">${o.tx_signature ? html`<code style="word-break:break-all">${o.tx_signature}</code>` : html`<span class="muted">Not given</span>`}</span></div>
      </div>

      <div class="card stack">
        <a class="btn block" href="${explorer}" target="_blank" rel="noopener noreferrer">${o.tx_signature ? "Open the transaction on Solscan" : "Open the address on Solscan"}</a>
        <button class="btn block" type="button" data-open-user="${o.user.id}">Open buyer</button>
      </div>

      ${
        o.status === "pending"
          ? html`<form id="badge-order-decision" class="card stack">
              <h3>Review</h3>
              <label>Message to the buyer<span class="hint">Added to the message the official account sends. Optional.</span><textarea name="note" maxlength="1000"></textarea></label>
              <div class="form-actions">
                <button class="btn danger" type="submit" value="reject">Reject</button>
                <button class="btn primary" type="submit" value="approve">Payment received, approve</button>
              </div>
            </form>`
          : ""
      }
    `,
  );
  if (!body) return;
  $("[data-open-user]", body)?.addEventListener("click", () => openUser(o.user.id, reload));
  $("#badge-order-decision", body)?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const action = event.submitter?.value ?? "approve";
    if (action === "reject" && !(await confirmDialog({ title: `Reject ${o.description}?`, message: "The buyer is told the order wasn't approved. This can't be undone.", confirm: "Reject" }))) return;
    const next = await act(
      event.submitter,
      () => api(`/admin/badge-orders/${o.id}`, { method: "POST", body: { action, note: form.note.value } }),
      action === "approve" ? `${o.description} is now on ${userName(o.user)}'s profile` : `${o.description} was rejected`,
    );
    if (next) {
      reload?.();
      refreshBadgeOrderCount();
      openBadgeOrder(next, reload);
    }
  });
}

function syncBadgeOrderCount(pending) {
  const link = $('#nav a[data-tab="badge-orders"]');
  if (!link) return;
  mount(link, html`Badge orders${pending ? html`<span class="nav-count">${fmtNumber(pending)}</span>` : ""}`);
}

async function refreshBadgeOrderCount() {
  if (!state.overview?.access?.operator) return;
  const data = await api("/admin/badge-orders?status=pending&limit=1").catch(() => null);
  if (data) syncBadgeOrderCount(data.counts.pending);
}

TABS["badge-orders"] = renderBadgeOrders;

import type { ReactNode } from "react";

import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { copyToClipboard } from "@utils/clipboard";
import { Alerts, RestAPI, TextInput, useEffect, useState } from "@webpack/common";

import { CoinLogo, openBuy, openSell, openSwap, openWallet, toast } from "./modals";
import { call, CURRENCIES, currency, displayUser, errorText, Lookup, MarketEntry, OwnedHandle, Overview, priceText, Trade, useOverview } from "./store";

const cardStyle = {
    backgroundColor: "var(--background-mod-subtle)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    display: "flex",
    flexDirection: "column" as const,
    gap: "var(--space-20, 20px)",
    padding: "var(--space-16, 16px)",
    width: "100%",
    boxSizing: "border-box" as const,
};
const cardHeader = { alignItems: "center", display: "grid", gridTemplateColumns: "auto minmax(0,1fr) auto" };
const listStyle = { display: "grid", gridGap: 12 };
const deleteStyle = {
    alignSelf: "center",
    color: "var(--interactive-text-default, var(--interactive-normal))",
    cursor: "pointer",
    margin: "0 8px",
    background: "none",
    border: "none",
    padding: 0,
};
const coinButton = {
    backgroundPosition: "50%",
    backgroundRepeat: "no-repeat",
    backgroundSize: "28px 28px, auto",
    borderRadius: "var(--radius-sm, 8px)",
    height: 44,
    width: 44,
    cursor: "pointer",
};

const subtle = { color: "var(--text-subtle, #b5bac1)" };
const section = { display: "flex", flexDirection: "column" as const, gap: 12, marginTop: 32 };
const row = { display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" as const };

const actionError = (err: unknown) => toast(errorText(err), "failure");

const DeleteIcon = () => (
    <svg aria-hidden="true" role="img" width="24" height="24" fill="none" viewBox="0 0 24 24">
        <path
            fill="currentColor"
            d="M17.3 18.7a1 1 0 0 0 1.4-1.4L13.42 12l5.3-5.3a1 1 0 0 0-1.42-1.4L12 10.58l-5.3-5.3a1 1 0 0 0-1.4 1.42L10.58 12l-5.3 5.3a1 1 0 1 0 1.42 1.4L12 13.42l5.3 5.3Z"
        />
    </svg>
);

export function WalletButtons({ innerClassName }: { innerClassName?: string }) {
    const { overview } = useOverview();
    return (
        <>
            {CURRENCIES.map((coin) => {
                const wallet = overview?.wallets.find((w) => w.currency === coin.id);
                return (
                    <div key={coin.id} style={{ position: "relative" }}>
                        <button
                            type="button"
                            aria-label={coin.name}
                            title={wallet ? `${coin.name}: ${wallet.address}` : `Add a ${coin.name} wallet`}
                            className={innerClassName}
                            style={{
                                ...coinButton,
                                backgroundImage: coin.dark ? `url("${coin.logo}"), radial-gradient(circle, #fff 15px, transparent 16px)` : `url("${coin.logo}")`,
                            }}
                            onClick={() => openWallet(coin.id, wallet?.address)}
                        />
                    </div>
                );
            })}
        </>
    );
}

function Card({
    icon,
    title,
    sub,
    actions,
    onDelete,
    deleteLabel,
}: {
    icon: ReactNode;
    title: ReactNode;
    sub?: ReactNode;
    actions?: ReactNode;
    onDelete?: () => void;
    deleteLabel?: string;
}) {
    return (
        <div style={cardStyle}>
            <div style={cardHeader}>
                {icon}
                <div style={{ minWidth: 0, marginInlineStart: 16 }}>
                    <div style={{ color: "var(--text-strong)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
                    {sub && <div style={{ ...subtle, fontSize: 14, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>}
                </div>
                {onDelete ? (
                    <button type="button" style={deleteStyle} aria-label={deleteLabel} title={deleteLabel} onClick={onDelete}>
                        <DeleteIcon />
                    </button>
                ) : (
                    <span />
                )}
            </div>
            {actions && <div style={row}>{actions}</div>}
        </div>
    );
}

const HandleIcon = ({ name }: { name: string }) => (
    <div
        style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            fontWeight: 700,
            color: "#fff",
            background: "var(--brand-500, #5865f2)",
        }}
    >
        {name[0]?.toUpperCase() ?? "@"}
    </div>
);

function Wallets({ overview }: { overview: Overview }) {
    if (!overview.wallets.length) return <Paragraph style={subtle}>No wallets yet. Pick a coin above and paste your address to get paid when you sell a handle.</Paragraph>;
    return (
        <div style={listStyle}>
            {overview.wallets.map((wallet) => {
                const coin = currency(wallet.currency);
                return (
                    <Card
                        key={wallet.currency}
                        icon={<CoinLogo id={wallet.currency} />}
                        title={coin?.name ?? wallet.currency}
                        sub={<span style={{ fontFamily: "var(--font-code, monospace)", wordBreak: "break-all" }}>{wallet.address}</span>}
                        onDelete={() =>
                            Alerts.show({
                                title: `Remove your ${coin?.name} wallet?`,
                                body: `Handles you're selling for ${coin?.symbol} come off the market.`,
                                confirmText: "Remove",
                                cancelText: "Cancel",
                                onConfirm: () => call("del", `/users/@me/wallets/${wallet.currency}`).catch(actionError),
                            })
                        }
                        deleteLabel="Remove wallet"
                        actions={
                            <>
                                <Button size="small" variant="secondary" onClick={() => copyToClipboard(wallet.address).then(() => toast("Copied address"))}>
                                    Copy Address
                                </Button>
                                <Button size="small" variant="secondary" onClick={() => openWallet(wallet.currency, wallet.address)}>
                                    Change
                                </Button>
                            </>
                        }
                    />
                );
            })}
        </div>
    );
}

function MyHandles({ overview }: { overview: Overview }) {
    const usingHandle = overview.handles.some((handle) => handle.active);
    const release = (handle: OwnedHandle) =>
        Alerts.show({
            title: `Release @${handle.name}?`,
            body: handle.active ? "You'll go back to your original username, and anyone can claim this handle." : "Anyone can claim this handle afterwards.",
            confirmText: "Release",
            cancelText: "Cancel",
            onConfirm: () => call("del", `/users/@me/handles/${encodeURIComponent(handle.name)}`).catch(actionError),
        });
    return (
        <div style={section}>
            <div style={{ ...row, justifyContent: "space-between" }}>
                <Heading tag="h3">Your handles</Heading>
                {usingHandle && (
                    <Button size="small" variant="secondary" onClick={() => call("put", "/users/@me/handles/active", { name: null }).catch(actionError)}>
                        Use {overview.base_username ? `@${overview.base_username}` : "my original username"}
                    </Button>
                )}
            </div>
            {!overview.handles.length && <Paragraph style={subtle}>You don't own any handles yet. Claim a free one or buy one below.</Paragraph>}
            <div style={listStyle}>
                {overview.handles.map((handle) => (
                    <Card
                        key={handle.name}
                        icon={<HandleIcon name={handle.name} />}
                        title={
                            <span>
                                @{handle.name}
                                {handle.active && <span style={{ marginInlineStart: 8, fontSize: 12, color: "var(--text-positive, #23a55a)" }}>IN USE</span>}
                            </span>
                        }
                        sub={
                            handle.listing
                                ? `For sale: ${priceText(handle.listing.price, handle.listing.currency, handle.listing.usd)}`
                                : `${handle.source === "claim" ? "Claimed" : handle.source === "purchase" ? "Bought" : handle.source === "swap" ? "Swapped" : "Given"} ${new Date(handle.acquired_at).toLocaleDateString()}`
                        }
                        onDelete={() => release(handle)}
                        deleteLabel="Release handle"
                        actions={
                            <>
                                {!handle.active && (
                                    <Button
                                        size="small"
                                        variant="primary"
                                        onClick={() =>
                                            call("put", "/users/@me/handles/active", { name: handle.name })
                                                .then(() => toast(`You're now @${handle.name}`))
                                                .catch(actionError)
                                        }
                                    >
                                        Use as Username
                                    </Button>
                                )}
                                <Button size="small" variant="secondary" onClick={() => openSell(handle.name, overview, handle.listing)}>
                                    {handle.listing ? "Change Price" : "Sell"}
                                </Button>
                                {handle.listing && (
                                    <Button
                                        size="small"
                                        variant="secondary"
                                        onClick={() => call("del", `/users/@me/handles/${encodeURIComponent(handle.name)}/listing`).catch(actionError)}
                                    >
                                        Stop Selling
                                    </Button>
                                )}
                            </>
                        }
                    />
                ))}
            </div>
        </div>
    );
}

const STATUS_TEXT: Record<Lookup["status"], string> = {
    available: "Nobody owns this handle. It's free to claim.",
    owned: "Someone owns this handle.",
    yours: "You already own this handle.",
    taken: "Someone is using this as their username, so it can't be claimed.",
    reserved: "This handle is reserved.",
    too_short: "Handles this short can't be claimed, only bought from their owner.",
    invalid: "",
};

function Finder({ overview }: { overview: Overview }) {
    const [query, setQuery] = useState("");
    const [result, setResult] = useState<Lookup | null>(null);
    const [busy, setBusy] = useState(false);
    const name = query.trim().replace(/^@/, "").toLowerCase();
    useEffect(() => {
        if (!name) return setResult(null);
        let live = true;
        const timer = setTimeout(() => {
            RestAPI.get({ url: `/handles/${encodeURIComponent(name)}` })
                .then((res: { body: Lookup }) => live && setResult(res.body))
                .catch((err: unknown) => live && setResult({ name, status: "invalid", reason: errorText(err) }));
        }, 300);
        return () => {
            live = false;
            clearTimeout(timer);
        };
    }, [name]);
    const claim = async () => {
        setBusy(true);
        try {
            await call("post", "/users/@me/handles", { name });
            toast(`@${name} is yours`);
            setResult({ name, status: "yours" });
        } catch (err) {
            actionError(err);
        } finally {
            setBusy(false);
        }
    };
    const left = Math.max(overview.limits.max_claimed - overview.limits.claimed, 0);
    const mine = overview.handles.map((handle) => handle.name);
    const owner = result?.owner ? displayUser(result.owner) : "the owner";
    return (
        <div style={section}>
            <Heading tag="h3">Claim or buy a handle</Heading>
            <Paragraph style={subtle}>
                You can claim {left} more free handle{left === 1 ? "" : "s"} ({overview.limits.claimed} of {overview.limits.max_claimed} used). Buying or swapping doesn't count.
            </Paragraph>
            <TextInput value={query} onChange={setQuery} placeholder="Search for a handle" />
            {result && result.name === name && (
                <Card
                    icon={<HandleIcon name={result.name} />}
                    title={`@${result.name}`}
                    sub={
                        result.status === "invalid"
                            ? result.reason
                            : result.listing
                              ? `${result.status === "yours" ? "You're selling it" : `${owner} is selling it`} for ${priceText(result.listing.price, result.listing.currency, result.listing.usd)}`
                              : result.status === "owned"
                                ? `${owner} owns this handle. It isn't for sale, but you can offer a swap.`
                                : STATUS_TEXT[result.status]
                    }
                    actions={
                        result.status === "available" ? (
                            <Button size="small" variant="primary" disabled={busy || left === 0} onClick={claim}>
                                {left === 0 ? "No Free Claims Left" : "Claim"}
                            </Button>
                        ) : result.status === "owned" ? (
                            <>
                                {result.listing && (
                                    <Button size="small" variant="primary" onClick={() => openBuy({ name: result.name, listing: result.listing!, owner })}>
                                        Buy
                                    </Button>
                                )}
                                <Button size="small" variant="secondary" onClick={() => openSwap(result.name, owner, mine)}>
                                    Offer a Swap
                                </Button>
                            </>
                        ) : undefined
                    }
                />
            )}
        </div>
    );
}

function Market({ overview }: { overview: Overview }) {
    const [entries, setEntries] = useState<MarketEntry[] | null>(null);
    useEffect(() => {
        RestAPI.get({ url: "/handles", query: { limit: 50 } } as never)
            .then((res: { body: { listings: MarketEntry[] } }) => setEntries(res.body.listings))
            .catch(() => setEntries([]));
    }, [overview.handles.length, overview.outgoing.length]);
    const mine = overview.handles.map((handle) => handle.name);
    const others = entries?.filter((entry) => !mine.includes(entry.name)) ?? [];
    return (
        <div style={section}>
            <Heading tag="h3">For sale</Heading>
            {entries === null && <Paragraph style={subtle}>Loading…</Paragraph>}
            {entries !== null && !others.length && <Paragraph style={subtle}>Nobody is selling a handle right now.</Paragraph>}
            <div style={listStyle}>
                {others.map((entry) => (
                    <Card
                        key={entry.name}
                        icon={<CoinLogo id={entry.listing.currency} />}
                        title={`@${entry.name}`}
                        sub={`${priceText(entry.listing.price, entry.listing.currency, entry.listing.usd)} · sold by ${displayUser(entry.owner)}`}
                        actions={
                            <>
                                <Button size="small" variant="primary" onClick={() => openBuy({ name: entry.name, listing: entry.listing, owner: displayUser(entry.owner) })}>
                                    Buy
                                </Button>
                                <Button size="small" variant="secondary" onClick={() => openSwap(entry.name, displayUser(entry.owner), mine)}>
                                    Offer a Swap
                                </Button>
                            </>
                        }
                    />
                ))}
            </div>
        </div>
    );
}

const tradeLine = (trade: Trade, incoming: boolean) => {
    const who = displayUser(incoming ? trade.buyer : trade.seller);
    if (trade.kind === "swap")
        return incoming ? `${who} offers @${trade.offered_handle} for your @${trade.handle}` : `You offered @${trade.offered_handle} to ${who} for @${trade.handle}`;
    return incoming
        ? `${who} wants to buy @${trade.handle} for ${priceText(trade.amount, trade.currency, trade.usd)}`
        : `You're buying @${trade.handle} from ${who} for ${priceText(trade.amount, trade.currency, trade.usd)}`;
};

const STATUS_LABEL: Record<Trade["status"], string> = {
    pending: "Waiting for an answer",
    completed: "Done",
    declined: "Declined",
    cancelled: "Cancelled",
    expired: "No longer possible",
};

function Offers({ overview }: { overview: Overview }) {
    const respond = (trade: Trade, action: "accept" | "decline" | "cancel") =>
        call("post", `/users/@me/handle-trades/${trade.id}`, { action })
            .then(() => toast(action === "accept" ? `@${trade.handle} handed over` : action === "decline" ? "Offer declined" : "Offer cancelled"))
            .catch(actionError);
    const accept = (trade: Trade) =>
        Alerts.show({
            title: trade.kind === "swap" ? `Swap @${trade.handle} for @${trade.offered_handle}?` : `Hand over @${trade.handle}?`,
            body:
                trade.kind === "swap"
                    ? "You'll get their handle and they'll get yours. This can't be undone."
                    : `Only accept once ${priceText(trade.amount, trade.currency)} is in your wallet. The handle moves to them straight away and this can't be undone.`,
            confirmText: trade.kind === "swap" ? "Swap" : "Payment Received",
            cancelText: "Cancel",
            onConfirm: () => respond(trade, "accept"),
        });
    const all = [...overview.incoming.map((trade) => ({ trade, incoming: true })), ...overview.outgoing.map((trade) => ({ trade, incoming: false }))].sort((a, b) =>
        a.trade.status === "pending" && b.trade.status !== "pending"
            ? -1
            : b.trade.status === "pending" && a.trade.status !== "pending"
              ? 1
              : b.trade.created_at.localeCompare(a.trade.created_at),
    );
    if (!all.length) return null;
    return (
        <div style={section}>
            <Heading tag="h3">Offers</Heading>
            <div style={listStyle}>
                {all.slice(0, 20).map(({ trade, incoming }) => (
                    <Card
                        key={trade.id}
                        icon={trade.kind === "swap" ? <HandleIcon name={trade.handle} /> : <CoinLogo id={trade.currency ?? ""} />}
                        title={tradeLine(trade, incoming)}
                        sub={
                            <>
                                {STATUS_LABEL[trade.status]} · {new Date(trade.created_at).toLocaleString()}
                                {trade.tx_url && (
                                    <>
                                        {" · "}
                                        <a href={trade.tx_url} target="_blank" rel="noreferrer noopener">
                                            View transaction
                                        </a>
                                    </>
                                )}
                                {incoming && !trade.tx_url && trade.address_url && trade.status === "pending" && (
                                    <>
                                        {" · "}
                                        <a href={trade.address_url} target="_blank" rel="noreferrer noopener">
                                            Check your wallet
                                        </a>
                                    </>
                                )}
                            </>
                        }
                        actions={
                            trade.status !== "pending" ? undefined : incoming ? (
                                <>
                                    <Button size="small" variant="positive" onClick={() => accept(trade)}>
                                        {trade.kind === "swap" ? "Accept Swap" : "Payment Received"}
                                    </Button>
                                    <Button size="small" variant="dangerSecondary" onClick={() => respond(trade, "decline")}>
                                        Decline
                                    </Button>
                                </>
                            ) : (
                                <Button size="small" variant="secondary" onClick={() => respond(trade, "cancel")}>
                                    Cancel Offer
                                </Button>
                            )
                        }
                    />
                ))}
            </div>
        </div>
    );
}

export function HandlesPanel() {
    const { overview, error } = useOverview();
    if (error && !overview) return <Paragraph style={{ color: "var(--text-danger, #f23f43)" }}>{error}</Paragraph>;
    if (!overview) return <Paragraph style={subtle}>Loading…</Paragraph>;
    if (!overview.enabled) return <Paragraph style={subtle}>Handles are turned off on this instance.</Paragraph>;
    return (
        <div className={Margins.top8}>
            <Heading tag="h3" className={Margins.bottom8}>
                Your wallets
            </Heading>
            <Wallets overview={overview} />
            <Offers overview={overview} />
            <MyHandles overview={overview} />
            <Finder overview={overview} />
            <Market overview={overview} />
        </div>
    );
}

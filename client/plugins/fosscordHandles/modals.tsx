import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { copyToClipboard } from "@utils/clipboard";
import { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, showToast, TextInput, useEffect, useState } from "@webpack/common";

import { call, CURRENCIES, currency, errorText, Listing, Overview, priceText } from "./store";

const errorStyle = { color: "var(--text-danger, #f23f43)", marginTop: 8 };
const codeStyle = {
    display: "block",
    padding: "8px 10px",
    borderRadius: 8,
    background: "var(--background-secondary, #2b2d31)",
    color: "var(--text-default, #dbdee1)",
    wordBreak: "break-all" as const,
    userSelect: "all" as const,
};

export const toast = (text: string, variant: "success" | "failure" = "success") => showToast({ text, variant } as never);

export function CoinLogo({ id, size = 32 }: { id: string; size?: number }) {
    const coin = currency(id);
    return (
        <img
            src={coin?.logo}
            alt={coin?.name ?? id}
            width={size}
            height={size}
            draggable={false}
            style={{ flexShrink: 0, borderRadius: "50%", ...(coin?.dark ? { background: "#fff", padding: size / 8, boxSizing: "border-box" as const } : {}) }}
        />
    );
}

function CopyRow({ label, value }: { label: string; value: string }) {
    return (
        <div style={{ marginBottom: 12 }}>
            <Heading tag="h5" className={Margins.bottom8}>
                {label}
            </Heading>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <code style={{ ...codeStyle, flex: 1, minWidth: 0 }}>{value}</code>
                <button
                    type="button"
                    className="vc-handles-copy"
                    onClick={() => copyToClipboard(value).then(() => toast(`Copied ${label.toLowerCase()}`))}
                    style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "none",
                        cursor: "pointer",
                        background: "var(--control-secondary-background-default, #4e5058)",
                        color: "var(--text-strong, #fff)",
                    }}
                >
                    Copy
                </button>
            </div>
        </div>
    );
}

export function CoinPicker({ ids, value, onChange }: { ids: string[]; value: string | null; onChange: (id: string) => void }) {
    return (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {ids.map((id) => {
                const coin = currency(id);
                const selected = id === value;
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onChange(id)}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            padding: "6px 12px 6px 6px",
                            borderRadius: 999,
                            cursor: "pointer",
                            color: "var(--text-strong, #fff)",
                            background: selected ? "var(--brand-500, #5865f2)" : "var(--background-mod-subtle, #2b2d31)",
                            border: `1px solid ${selected ? "var(--brand-500, #5865f2)" : "var(--border-subtle, #3f4147)"}`,
                        }}
                    >
                        <CoinLogo id={id} size={20} />
                        {coin?.symbol ?? id.toUpperCase()}
                    </button>
                );
            })}
        </div>
    );
}

function useAction() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const run = async (action: () => Promise<unknown>, done?: () => void) => {
        setBusy(true);
        setError(null);
        try {
            await action();
            done?.();
        } catch (err) {
            setError(errorText(err));
        } finally {
            setBusy(false);
        }
    };
    return { busy, error, setError, run };
}

function WalletModal({ id, existing, ...props }: RenderModalProps & { id: string; existing?: string }) {
    const coin = currency(id) ?? CURRENCIES[0];
    const [address, setAddress] = useState(existing ?? "");
    const { busy, error, run } = useAction();
    const save = () =>
        run(
            () => call("put", `/users/@me/wallets/${coin.id}`, { address: address.trim() }),
            () => {
                toast(`${coin.name} wallet saved`);
                props.onClose();
            },
        );
    const remove = () =>
        run(
            () => call("del", `/users/@me/wallets/${coin.id}`),
            () => {
                toast(`${coin.name} wallet removed`);
                props.onClose();
            },
        );
    return (
        <Modal
            {...props}
            size="sm"
            title={existing ? `Your ${coin.name} wallet` : `Add a ${coin.name} wallet`}
            actions={[
                ...(existing ? [{ text: "Remove", variant: "critical-primary", onClick: remove, disabled: busy }] : []),
                { text: "Cancel", variant: "secondary", onClick: props.onClose },
                { text: busy ? "Saving…" : "Save", variant: "primary", onClick: save, disabled: busy || !address.trim() },
            ]}
        >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginBottom: 16 }}>
                <CoinLogo id={coin.id} size={64} />
                <Paragraph style={{ textAlign: "center" }}>
                    Buyers send {coin.symbol} to this address when they buy a handle you list in {coin.symbol}. Double-check it: payments sent to a wrong address can't be
                    recovered.
                </Paragraph>
            </div>
            <Heading tag="h5" className={Margins.bottom8}>
                {coin.name} address
            </Heading>
            <TextInput value={address} onChange={setAddress} placeholder={coin.id === "eth" || coin.id === "bnb" ? "0x…" : `Your ${coin.symbol} address`} autoFocus />
            {error && <Paragraph style={errorStyle}>{error}</Paragraph>}
        </Modal>
    );
}

export const openWallet = (id: string, existing?: string) => openModal((props) => <WalletModal {...props} id={id} existing={existing} />);

function SellModal({ name, overview, listing, ...props }: RenderModalProps & { name: string; overview: Overview; listing: Listing | null }) {
    const ids = overview.wallets.map((wallet) => wallet.currency);
    const [coinId, setCoinId] = useState<string | null>(listing?.currency ?? ids[0] ?? null);
    const [price, setPrice] = useState(listing?.price ?? "");
    const { busy, error, run } = useAction();
    const rate = coinId ? overview.rates?.[coinId] : undefined;
    const usd = rate && Number(price) > 0 ? (Number(price) * rate).toFixed(2) : null;
    const list = () =>
        run(
            () => call("put", `/users/@me/handles/${encodeURIComponent(name)}/listing`, { price: price.trim(), currency: coinId }),
            () => {
                toast(`@${name} is for sale`);
                props.onClose();
            },
        );
    return (
        <Modal
            {...props}
            size="sm"
            title={`Sell @${name}`}
            actions={[
                { text: "Cancel", variant: "secondary", onClick: props.onClose },
                { text: busy ? "Listing…" : listing ? "Update Listing" : "List for Sale", variant: "primary", onClick: list, disabled: busy || !coinId || !(Number(price) > 0) },
            ]}
        >
            {ids.length === 0 ? (
                <Paragraph>Add a wallet first, from the coins at the top of this page. Buyers pay straight into it.</Paragraph>
            ) : (
                <>
                    <Heading tag="h5" className={Margins.bottom8}>
                        Get paid in
                    </Heading>
                    <CoinPicker ids={ids} value={coinId} onChange={setCoinId} />
                    <Heading tag="h5" className={Margins.top16} style={{ marginBottom: 8 }}>
                        Price ({currency(coinId)?.symbol ?? ""})
                    </Heading>
                    <TextInput value={price} onChange={setPrice} placeholder="0.5" />
                    {usd && <Paragraph style={{ marginTop: 8, color: "var(--text-subtle)" }}>About ${usd} at today's price.</Paragraph>}
                    <Paragraph style={{ marginTop: 12, color: "var(--text-subtle)" }}>
                        Buyers send the payment to your {currency(coinId)?.name} wallet and tell you. The handle only moves once you check the payment arrived and accept.
                    </Paragraph>
                </>
            )}
            {error && <Paragraph style={errorStyle}>{error}</Paragraph>}
        </Modal>
    );
}

export const openSell = (name: string, overview: Overview, listing: Listing | null) =>
    openModal((props) => <SellModal {...props} name={name} overview={overview} listing={listing} />);

type SellerInfo = { name: string; listing: Listing; owner: string; address?: string };

function BuyModal({ info, ...props }: RenderModalProps & { info: SellerInfo }) {
    const coin = currency(info.listing.currency);
    const [address, setAddress] = useState<string | null>(info.address ?? null);
    const [tx, setTx] = useState("");
    const [sent, setSent] = useState(false);
    const { busy, error, run } = useAction();
    useEffect(() => {
        if (address) return;
        call("get", `/handles/${encodeURIComponent(info.name)}/seller`)
            .then((data) => setAddress((data as { address?: string })?.address ?? null))
            .catch(() => setAddress(null));
    }, []);
    const submit = () =>
        run(
            () => call("post", `/handles/${encodeURIComponent(info.name)}/purchase`, { tx_hash: tx.trim() || null }),
            () => setSent(true),
        );
    return (
        <Modal
            {...props}
            size="md"
            title={`Buy @${info.name}`}
            actions={
                sent
                    ? [{ text: "Close", variant: "primary", onClick: props.onClose }]
                    : [
                          { text: "Cancel", variant: "secondary", onClick: props.onClose },
                          { text: busy ? "Sending…" : "I've Sent It", variant: "primary", onClick: submit, disabled: busy || !address },
                      ]
            }
        >
            {sent ? (
                <Paragraph>
                    Your offer is in. {info.owner} gets a message, checks the payment and hands @{info.name} over. You'll get a DM from the official account either way.
                </Paragraph>
            ) : (
                <>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
                        <CoinLogo id={info.listing.currency} size={40} />
                        <Paragraph>
                            Send exactly <strong>{priceText(info.listing.price, info.listing.currency, info.listing.usd)}</strong> to {info.owner}'s {coin?.name} wallet, then press
                            I've Sent It. Payments go straight to the seller, so only buy from people you trust.
                        </Paragraph>
                    </div>
                    <CopyRow label={`Amount (${coin?.symbol ?? ""})`} value={info.listing.price} />
                    {address ? <CopyRow label={`${coin?.name ?? ""} address`} value={address} /> : <Paragraph className={Margins.bottom16}>Loading the address…</Paragraph>}
                    <Heading tag="h5" className={Margins.bottom8}>
                        Transaction ID (optional)
                    </Heading>
                    <TextInput value={tx} onChange={setTx} placeholder="Paste it so the seller can find your payment faster" />
                </>
            )}
            {error && <Paragraph style={errorStyle}>{error}</Paragraph>}
        </Modal>
    );
}

export const openBuy = (info: SellerInfo) => openModal((props) => <BuyModal {...props} info={info} />);

function SwapModal({ name, owner, mine, ...props }: RenderModalProps & { name: string; owner: string; mine: string[] }) {
    const [offer, setOffer] = useState<string | null>(mine[0] ?? null);
    const { busy, error, run } = useAction();
    const submit = () =>
        run(
            () => call("post", `/handles/${encodeURIComponent(name)}/swap`, { offer }),
            () => {
                toast(`Swap offer sent to ${owner}`);
                props.onClose();
            },
        );
    return (
        <Modal
            {...props}
            size="sm"
            title={`Swap for @${name}`}
            actions={[
                { text: "Cancel", variant: "secondary", onClick: props.onClose },
                { text: busy ? "Sending…" : "Offer Swap", variant: "primary", onClick: submit, disabled: busy || !offer },
            ]}
        >
            {mine.length === 0 ? (
                <Paragraph>You need a handle of your own to offer. Claim one first.</Paragraph>
            ) : (
                <>
                    <Paragraph className={Margins.bottom16}>Pick which of your handles to give {owner}. If they accept, you swap straight away.</Paragraph>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {mine.map((handle) => (
                            <button
                                key={handle}
                                type="button"
                                aria-pressed={offer === handle}
                                onClick={() => setOffer(handle)}
                                style={{
                                    padding: "6px 12px",
                                    borderRadius: 999,
                                    cursor: "pointer",
                                    color: "var(--text-strong, #fff)",
                                    background: offer === handle ? "var(--brand-500, #5865f2)" : "var(--background-mod-subtle, #2b2d31)",
                                    border: `1px solid ${offer === handle ? "var(--brand-500, #5865f2)" : "var(--border-subtle, #3f4147)"}`,
                                }}
                            >
                                @{handle}
                            </button>
                        ))}
                    </div>
                </>
            )}
            {error && <Paragraph style={errorStyle}>{error}</Paragraph>}
        </Modal>
    );
}

export const openSwap = (name: string, owner: string, mine: string[]) => openModal((props) => <SwapModal {...props} name={name} owner={owner} mine={mine} />);

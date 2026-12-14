import { RestAPI, useEffect, useState } from "@webpack/common";

export type Currency = { id: string; name: string; symbol: string; logo: string; dark?: boolean };
export type Wallet = { currency: string; address: string; created_at: string };
export type Listing = { price: string; currency: string; usd: string | null; listed_at: string };
export type OwnedHandle = { name: string; active: boolean; source: string; acquired_at: string; listing: Listing | null };
export type PublicUser = { id: string; username?: string; global_name?: string | null; avatar?: string | null };
export type Trade = {
    id: string;
    kind: "purchase" | "swap";
    handle: string;
    offered_handle: string | null;
    seller: PublicUser;
    buyer: PublicUser;
    currency: string | null;
    amount: string | null;
    usd: string | null;
    address: string | null;
    tx_hash: string | null;
    tx_url: string | null;
    address_url: string | null;
    status: "pending" | "completed" | "declined" | "cancelled" | "expired";
    created_at: string;
};
export type Overview = {
    enabled: boolean;
    username: string;
    base_username: string | null;
    currencies: Currency[];
    rates: Record<string, number>;
    wallets: Wallet[];
    handles: OwnedHandle[];
    incoming: Trade[];
    outgoing: Trade[];
    limits: { max_claimed: number; claimed: number; min_claim_length: number };
};
export type Lookup = {
    name: string;
    status: "available" | "owned" | "yours" | "taken" | "reserved" | "too_short" | "invalid";
    reason?: string;
    owner?: PublicUser | null;
    listing?: Listing | null;
};
export type MarketEntry = { name: string; owner: PublicUser; listing: Listing };

export const CURRENCIES: Currency[] = [
    { id: "btc", name: "Bitcoin", symbol: "BTC", logo: "/assets/crypto/btc.svg" },
    { id: "eth", name: "Ethereum", symbol: "ETH", logo: "/assets/crypto/eth.svg", dark: true },
    { id: "sol", name: "Solana", symbol: "SOL", logo: "/assets/crypto/sol.svg" },
    { id: "ltc", name: "Litecoin", symbol: "LTC", logo: "/assets/crypto/ltc.svg" },
    { id: "doge", name: "Dogecoin", symbol: "DOGE", logo: "/assets/crypto/doge.svg" },
    { id: "xrp", name: "XRP", symbol: "XRP", logo: "/assets/crypto/xrp.svg", dark: true },
    { id: "trx", name: "TRON", symbol: "TRX", logo: "/assets/crypto/trx.svg" },
    { id: "bnb", name: "BNB", symbol: "BNB", logo: "/assets/crypto/bnb.svg" },
];

export const currency = (id: string | null | undefined) => CURRENCIES.find((c) => c.id === id);

let overview: Overview | null = null;
let error: string | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const errorText = (err: unknown) => {
    const body = (err as { body?: { message?: string; errors?: unknown } })?.body;
    return body?.message ?? (err instanceof Error ? err.message : "Something went wrong, try again.");
};

export function refresh() {
    loading ??= RestAPI.get({ url: "/users/@me/handles" })
        .then((res: { body: Overview }) => {
            overview = res.body;
            error = null;
        })
        .catch((err: unknown) => {
            error = errorText(err);
        })
        .finally(() => {
            loading = null;
            emit();
        });
    return loading;
}

export function setOverview(next: Overview) {
    overview = next;
    error = null;
    emit();
}

export async function call(method: "get" | "post" | "put" | "del", url: string, body?: unknown) {
    const res = await RestAPI[method]({ url, body } as never);
    const data = (res as { body?: unknown }).body;
    if (data && typeof data === "object" && "handles" in data && "wallets" in data) setOverview(data as Overview);
    else if (method !== "get") await refresh();
    return data;
}

export function useOverview() {
    const [, setTick] = useState(0);
    useEffect(() => {
        const listener = () => setTick((tick) => tick + 1);
        listeners.add(listener);
        if (!overview && !loading) refresh();
        return () => {
            listeners.delete(listener);
        };
    }, []);
    return { overview, error };
}

export const displayUser = (user: PublicUser) => user.global_name || (user.username ? `@${user.username}` : user.id);

export const priceText = (amount: string | null | undefined, currencyId: string | null | undefined, usd?: string | null) => {
    const symbol = currency(currencyId)?.symbol ?? currencyId?.toUpperCase() ?? "";
    return `${amount} ${symbol}${usd ? ` (≈ $${usd})` : ""}`;
};

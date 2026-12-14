import { In } from "typeorm";
import { HTTPError } from "lambert-server/HTTPError";
import { CryptoWallet, Handle, HandleSource, HandleTrade, HandleTradeKind, User } from "@spacebar/database";
import { broadcastUserUpdate, Config, emitEvent, Snowflake } from "@spacebar/util";
import { sendSystemDM } from "./systemAccounts";

export type CurrencyId = "btc" | "eth" | "sol" | "ltc" | "doge" | "xrp" | "trx" | "bnb";

type Currency = { id: CurrencyId; name: string; symbol: string; coingecko: string; address: RegExp; tx: RegExp; txUrl: string; addressUrl: string };

const BASE58 = "[1-9A-HJ-NP-Za-km-z]";

export const CURRENCIES: Currency[] = [
    {
        id: "btc",
        name: "Bitcoin",
        symbol: "BTC",
        coingecko: "bitcoin",
        address: new RegExp(`^(bc1[02-9ac-hj-np-z]{11,71}|[13]${BASE58}{25,34})$`),
        tx: /^[0-9a-fA-F]{64}$/,
        txUrl: "https://mempool.space/tx/",
        addressUrl: "https://mempool.space/address/",
    },
    {
        id: "eth",
        name: "Ethereum",
        symbol: "ETH",
        coingecko: "ethereum",
        address: /^0x[0-9a-fA-F]{40}$/,
        tx: /^0x[0-9a-fA-F]{64}$/,
        txUrl: "https://etherscan.io/tx/",
        addressUrl: "https://etherscan.io/address/",
    },
    {
        id: "sol",
        name: "Solana",
        symbol: "SOL",
        coingecko: "solana",
        address: new RegExp(`^${BASE58}{32,44}$`),
        tx: new RegExp(`^${BASE58}{64,100}$`),
        txUrl: "https://solscan.io/tx/",
        addressUrl: "https://solscan.io/account/",
    },
    {
        id: "ltc",
        name: "Litecoin",
        symbol: "LTC",
        coingecko: "litecoin",
        address: new RegExp(`^(ltc1[02-9ac-hj-np-z]{11,71}|[LM3]${BASE58}{26,33})$`),
        tx: /^[0-9a-fA-F]{64}$/,
        txUrl: "https://blockchair.com/litecoin/transaction/",
        addressUrl: "https://blockchair.com/litecoin/address/",
    },
    {
        id: "doge",
        name: "Dogecoin",
        symbol: "DOGE",
        coingecko: "dogecoin",
        address: new RegExp(`^[DA9]${BASE58}{25,34}$`),
        tx: /^[0-9a-fA-F]{64}$/,
        txUrl: "https://blockchair.com/dogecoin/transaction/",
        addressUrl: "https://blockchair.com/dogecoin/address/",
    },
    {
        id: "xrp",
        name: "XRP",
        symbol: "XRP",
        coingecko: "ripple",
        address: new RegExp(`^r${BASE58}{24,34}$`),
        tx: /^[0-9a-fA-F]{64}$/,
        txUrl: "https://xrpscan.com/tx/",
        addressUrl: "https://xrpscan.com/account/",
    },
    {
        id: "trx",
        name: "TRON",
        symbol: "TRX",
        coingecko: "tron",
        address: new RegExp(`^T${BASE58}{33}$`),
        tx: /^[0-9a-fA-F]{64}$/,
        txUrl: "https://tronscan.org/#/transaction/",
        addressUrl: "https://tronscan.org/#/address/",
    },
    {
        id: "bnb",
        name: "BNB",
        symbol: "BNB",
        coingecko: "binancecoin",
        address: /^0x[0-9a-fA-F]{40}$/,
        tx: /^0x[0-9a-fA-F]{64}$/,
        txUrl: "https://bscscan.com/tx/",
        addressUrl: "https://bscscan.com/address/",
    },
];

const byId = new Map(CURRENCIES.map((currency) => [currency.id, currency]));
export const findCurrency = (id: unknown) => (typeof id === "string" ? byId.get(id.toLowerCase() as CurrencyId) : undefined);
const currencyOrThrow = (id: unknown) => {
    const currency = findCurrency(id);
    if (!currency) throw new HTTPError(`currency must be one of ${CURRENCIES.map((c) => c.id).join(", ")}`, 400);
    return currency;
};

export const describeCurrencies = () => CURRENCIES.map(({ id, name, symbol }) => ({ id, name, symbol, logo: `/assets/crypto/${id}.svg` }));

const RATE_TTL_MS = 60_000;
let rateCache: { at: number; usd: Record<string, number> } | null = null;
let rateInflight: Promise<Record<string, number> | null> | null = null;

async function fetchRates() {
    const ids = CURRENCIES.map((c) => c.coingecko).join(",");
    try {
        const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`, {
            signal: AbortSignal.timeout(5_000),
            headers: { accept: "application/json" },
        });
        if (!response.ok) return null;
        const body = (await response.json()) as Record<string, { usd?: unknown }>;
        const usd: Record<string, number> = {};
        for (const currency of CURRENCIES) {
            const value = Number(body?.[currency.coingecko]?.usd);
            if (Number.isFinite(value) && value > 0) usd[currency.id] = value;
        }
        return Object.keys(usd).length ? usd : null;
    } catch {
        return null;
    }
}

export async function usdRates(now = Date.now()) {
    if (rateCache && now - rateCache.at < RATE_TTL_MS) return rateCache.usd;
    rateInflight ??= fetchRates().finally(() => {
        rateInflight = null;
    });
    const usd = await rateInflight;
    if (usd) rateCache = { at: now, usd };
    return usd ?? rateCache?.usd ?? {};
}

export const resetHandleRates = () => {
    rateCache = null;
    rateInflight = null;
};

const usdValue = (rates: Record<string, number>, currency: string | null, amount: string | null) => {
    const rate = currency ? rates[currency] : undefined;
    if (!rate || !amount) return null;
    return (Number(amount) * rate).toFixed(2);
};

const settings = () => Config.get().handles;

export const normalizeHandle = (name: unknown) => (typeof name === "string" ? name.trim().replace(/^@/, "").toLowerCase() : "");

export function validateHandle(name: string) {
    if (name.length < 2 || name.length > 32) throw new HTTPError("Handles are 2 to 32 characters long", 400);
    if (!/^[a-z0-9_.]+$/.test(name) || name.includes(".."))
        throw new HTTPError("Handles can only use lowercase letters, numbers, underscores and periods, without two periods in a row", 400);
}

const isReserved = (name: string) => (settings().reserved ?? []).some((reserved) => reserved.toLowerCase() === name) || User.isUsernameBlacklisted(name);

const ensureEnabled = () => {
    if (!settings().enabled) throw new HTTPError("Handles are turned off on this instance", 403);
};

const publicUser = (user?: Pick<User, "id" | "username" | "discriminator" | "global_name" | "avatar"> | null) =>
    user ? { id: user.id, username: user.username, discriminator: user.discriminator, global_name: user.global_name ?? null, avatar: user.avatar ?? null } : null;

async function usersById(ids: string[]) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return new Map<string, User>();
    const users = await User.find({ where: { id: In(unique) }, select: { id: true, username: true, discriminator: true, global_name: true, avatar: true } });
    return new Map(users.map((user) => [user.id, user]));
}

async function setUsername(user: User, username: string) {
    if (user.username === username) return;
    user.username = username;
    await User.update({ id: user.id }, { username, base_username: user.base_username ?? null });
    await emitEvent({ event: "USER_UPDATE", user_id: user.id, data: user.toPrivateUser() });
    await broadcastUserUpdate(user.id).catch(() => undefined);
}

async function fallbackUsername(user: User) {
    const base = user.base_username?.trim();
    if (base && !(await User.isUsernameTaken(base, user.id))) return base;
    return User.suggestUsername(base || user.global_name || user.username, user.id);
}

async function loseHandle(user_id: string, name: string, replacement?: string) {
    const user = await User.findOne({ where: { id: user_id } });
    if (!user || user.username !== name) return;
    await setUsername(user, replacement ?? (await fallbackUsername(user)));
}

async function closeTradesFor(names: string[], except?: string) {
    const trades = await HandleTrade.find({
        where: [
            { status: "pending", handle: In(names) },
            { status: "pending", offered_handle: In(names) },
        ],
    });
    const closing = trades.filter((trade) => trade.id !== except);
    if (!closing.length) return;
    await HandleTrade.update({ id: In(closing.map((trade) => trade.id)) }, { status: "expired", resolved_at: new Date() });
}

const notify = (user_id: string, content: string) => sendSystemDM("official", user_id, { content }).catch((error) => console.error("[Handles] couldn't send a DM", error));

const listingOf = (handle: Handle, rates: Record<string, number>) =>
    handle.listed_at && handle.price && handle.price_currency
        ? { price: handle.price, currency: handle.price_currency, usd: usdValue(rates, handle.price_currency, handle.price), listed_at: handle.listed_at.toISOString() }
        : null;

export async function describeTrades(trades: HandleTrade[], rates?: Record<string, number>) {
    const usd = rates ?? (await usdRates());
    const users = await usersById(trades.flatMap((trade) => [trade.seller_id, trade.buyer_id]));
    return trades.map((trade) => {
        const currency = trade.currency ? findCurrency(trade.currency) : undefined;
        return {
            id: trade.id,
            kind: trade.kind,
            handle: trade.handle,
            offered_handle: trade.offered_handle,
            seller: publicUser(users.get(trade.seller_id)) ?? { id: trade.seller_id },
            buyer: publicUser(users.get(trade.buyer_id)) ?? { id: trade.buyer_id },
            currency: trade.currency,
            amount: trade.amount,
            usd: usdValue(usd, trade.currency, trade.amount),
            address: trade.address,
            tx_hash: trade.tx_hash,
            tx_url: currency && trade.tx_hash ? currency.txUrl + trade.tx_hash : null,
            address_url: currency && trade.address ? currency.addressUrl + trade.address : null,
            status: trade.status,
            created_at: trade.created_at.toISOString(),
            resolved_at: trade.resolved_at?.toISOString() ?? null,
        };
    });
}

export async function handlesOverview(user_id: string) {
    const user = await User.findOneOrFail({ where: { id: user_id } });
    const [wallets, handles, trades, rates] = await Promise.all([
        CryptoWallet.find({ where: { user_id }, order: { created_at: "ASC" } }),
        Handle.find({ where: { owner_id: user_id }, order: { acquired_at: "ASC" } }),
        HandleTrade.find({ where: [{ seller_id: user_id }, { buyer_id: user_id }], order: { created_at: "DESC" }, take: 50 }),
        usdRates(),
    ]);
    const described = await describeTrades(trades, rates);
    const { maxClaimed, minClaimLength, enabled } = settings();
    return {
        enabled,
        username: user.username,
        base_username: user.base_username ?? null,
        currencies: describeCurrencies(),
        rates,
        wallets: wallets.map((wallet) => ({ currency: wallet.currency, address: wallet.address, created_at: wallet.created_at.toISOString() })),
        handles: handles.map((handle) => ({
            name: handle.name,
            active: handle.name === user.username,
            source: handle.source,
            acquired_at: handle.acquired_at.toISOString(),
            listing: listingOf(handle, rates),
        })),
        incoming: described.filter((trade) => trade.seller.id === user_id),
        outgoing: described.filter((trade) => trade.buyer.id === user_id),
        limits: { max_claimed: maxClaimed, claimed: handles.filter((handle) => handle.source === "claim").length, min_claim_length: minClaimLength },
    };
}

export async function lookupHandle(rawName: unknown, user_id: string) {
    const name = normalizeHandle(rawName);
    try {
        validateHandle(name);
    } catch (error) {
        return { name, status: "invalid" as const, reason: (error as Error).message };
    }
    const handle = await Handle.findOne({ where: { name } });
    if (handle) {
        const owner = (await usersById([handle.owner_id])).get(handle.owner_id);
        return { name, status: handle.owner_id === user_id ? ("yours" as const) : ("owned" as const), owner: publicUser(owner), listing: listingOf(handle, await usdRates()) };
    }
    if (isReserved(name)) return { name, status: "reserved" as const };
    if (name.length < settings().minClaimLength) return { name, status: "too_short" as const };
    if (await User.isUsernameTaken(name, user_id)) return { name, status: "taken" as const };
    return { name, status: "available" as const };
}

export async function listMarket(query: { q?: unknown; limit?: unknown; before?: unknown }) {
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const search = normalizeHandle(query.q).replace(/[%_\\]/g, "");
    const builder = Handle.createQueryBuilder("h").where("h.listed_at IS NOT NULL").orderBy("h.listed_at", "DESC").take(limit);
    if (search) builder.andWhere("h.name LIKE :q", { q: `%${search}%` });
    const handles = await builder.getMany();
    const [owners, rates] = await Promise.all([usersById(handles.map((handle) => handle.owner_id)), usdRates()]);
    return handles.map((handle) => ({ name: handle.name, owner: publicUser(owners.get(handle.owner_id)) ?? { id: handle.owner_id }, listing: listingOf(handle, rates) }));
}

export async function claimHandle(user_id: string, rawName: unknown) {
    ensureEnabled();
    const name = normalizeHandle(rawName);
    validateHandle(name);
    if (isReserved(name)) throw new HTTPError("That handle is reserved", 403);
    if (name.length < settings().minClaimLength) throw new HTTPError(`Handles shorter than ${settings().minClaimLength} characters can't be claimed, only bought`, 400);
    if (await Handle.findOne({ where: { name } })) throw new HTTPError("Someone already owns that handle", 409);
    if (await User.isUsernameTaken(name, user_id)) throw new HTTPError("Someone is already using that name", 409);
    const claimed = await Handle.count({ where: { owner_id: user_id, source: "claim" } });
    if (claimed >= settings().maxClaimed) throw new HTTPError(`You can claim up to ${settings().maxClaimed} handles. Release one or buy one from someone instead`, 400);
    try {
        return await Handle.create({ name, owner_id: user_id, source: "claim", acquired_at: new Date(), price: null, price_currency: null, listed_at: null }).save();
    } catch {
        throw new HTTPError("Someone already owns that handle", 409);
    }
}

async function ownedHandle(user_id: string, rawName: unknown) {
    const name = normalizeHandle(rawName);
    const handle = await Handle.findOne({ where: { name } });
    if (!handle || handle.owner_id !== user_id) throw new HTTPError("You don't own that handle", 404);
    return handle;
}

export async function releaseHandle(user_id: string, rawName: unknown) {
    const handle = await ownedHandle(user_id, rawName);
    await Handle.delete({ name: handle.name });
    await closeTradesFor([handle.name]);
    await loseHandle(user_id, handle.name);
}

export async function useHandle(user_id: string, rawName: unknown) {
    ensureEnabled();
    const user = await User.findOneOrFail({ where: { id: user_id } });
    if (rawName === null || rawName === undefined || rawName === "") {
        const owned = await Handle.findOne({ where: { name: user.username, owner_id: user_id } });
        if (!owned) return user;
        await setUsername(user, await fallbackUsername(user));
        return user;
    }
    const handle = await ownedHandle(user_id, rawName);
    if (!user.base_username || !(await Handle.findOne({ where: { name: user.username, owner_id: user_id } }))) user.base_username = user.username;
    await setUsername(user, handle.name);
    return user;
}

const PRICE = /^\d{1,12}(\.\d{1,8})?$/;

export async function listHandle(user_id: string, rawName: unknown, body: { price?: unknown; currency?: unknown }) {
    ensureEnabled();
    const handle = await ownedHandle(user_id, rawName);
    const currency = currencyOrThrow(body.currency);
    const price = typeof body.price === "string" || typeof body.price === "number" ? String(body.price).trim() : "";
    if (!PRICE.test(price) || Number(price) <= 0) throw new HTTPError("price must be a positive amount with up to 8 decimal places", 400);
    if (!(await CryptoWallet.findOne({ where: { user_id, currency: currency.id } })))
        throw new HTTPError(`Add a ${currency.name} wallet first, so buyers know where to send the ${currency.symbol}`, 400);
    handle.price = price.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
    handle.price_currency = currency.id;
    handle.listed_at = new Date();
    return handle.save();
}

export async function unlistHandle(user_id: string, rawName: unknown) {
    const handle = await ownedHandle(user_id, rawName);
    handle.price = null;
    handle.price_currency = null;
    handle.listed_at = null;
    return handle.save();
}

export async function setWallet(user_id: string, rawCurrency: unknown, rawAddress: unknown) {
    ensureEnabled();
    const currency = currencyOrThrow(rawCurrency);
    const address = typeof rawAddress === "string" ? rawAddress.trim() : "";
    if (!currency.address.test(address)) throw new HTTPError(`That isn't a valid ${currency.name} address`, 400);
    const existing = await CryptoWallet.findOne({ where: { user_id, currency: currency.id } });
    if (existing) {
        existing.address = address;
        return existing.save();
    }
    return CryptoWallet.create({ id: Snowflake.generate(), user_id, currency: currency.id, address, created_at: new Date() }).save();
}

export async function removeWallet(user_id: string, rawCurrency: unknown) {
    const currency = currencyOrThrow(rawCurrency);
    await CryptoWallet.delete({ user_id, currency: currency.id });
    await Handle.update({ owner_id: user_id, price_currency: currency.id }, { price: null, price_currency: null, listed_at: null });
}

const cleanTx = (currency: Currency, value: unknown) => {
    if (value == null || value === "") return null;
    const tx = typeof value === "string" ? value.trim() : "";
    if (!currency.tx.test(tx)) throw new HTTPError(`tx_hash must be a ${currency.name} transaction id`, 400);
    return tx;
};

async function assertTradeRoom(buyer_id: string) {
    const pending = await HandleTrade.count({ where: { buyer_id, status: "pending" } });
    if (pending >= settings().maxPendingTrades) throw new HTTPError(`You already have ${settings().maxPendingTrades} offers waiting for an answer`, 400);
}

async function createTrade(kind: HandleTradeKind, handle: Handle, buyer_id: string, extra: Partial<HandleTrade>) {
    const duplicate = await HandleTrade.findOne({ where: { handle: handle.name, buyer_id, status: "pending" } });
    if (duplicate) throw new HTTPError("You already have an offer waiting on that handle", 409);
    return HandleTrade.create({
        id: Snowflake.generate(),
        kind,
        handle: handle.name,
        seller_id: handle.owner_id,
        buyer_id,
        offered_handle: null,
        currency: null,
        amount: null,
        address: null,
        tx_hash: null,
        status: "pending",
        created_at: new Date(),
        resolved_at: null,
        ...extra,
    }).save();
}

const displayName = (user: User) => `**${user.global_name || user.username}** (@${user.username})`;

export async function purchaseHandle(buyer_id: string, rawName: unknown, body: { tx_hash?: unknown }) {
    ensureEnabled();
    const name = normalizeHandle(rawName);
    const handle = await Handle.findOne({ where: { name } });
    if (!handle) throw new HTTPError("Nobody owns that handle. Claim it instead", 404);
    if (handle.owner_id === buyer_id) throw new HTTPError("You already own that handle", 400);
    if (!handle.listed_at || !handle.price || !handle.price_currency) throw new HTTPError("That handle isn't for sale", 400);
    const currency = currencyOrThrow(handle.price_currency);
    const wallet = await CryptoWallet.findOne({ where: { user_id: handle.owner_id, currency: currency.id } });
    if (!wallet) throw new HTTPError("The seller has no wallet for that currency anymore", 409);
    const tx_hash = cleanTx(currency, body.tx_hash);
    await assertTradeRoom(buyer_id);
    const trade = await createTrade("purchase", handle, buyer_id, { currency: currency.id, amount: handle.price, address: wallet.address, tx_hash });
    const buyer = await User.findOneOrFail({ where: { id: buyer_id } });
    await notify(
        handle.owner_id,
        [
            `${displayName(buyer)} wants to buy your handle **@${handle.name}** for **${trade.amount} ${currency.symbol}**.`,
            `They say they sent it to \`${wallet.address}\`.`,
            trade.tx_hash ? `Transaction: ${currency.txUrl}${trade.tx_hash}` : `They didn't give a transaction id. Check ${currency.addressUrl}${wallet.address}`,
            "Once the payment is in your wallet, accept the offer in User Settings > Handles to hand the handle over. Decline it if it never arrives.",
        ].join("\n"),
    );
    return trade;
}

export async function offerSwap(buyer_id: string, rawName: unknown, body: { offer?: unknown }) {
    ensureEnabled();
    const name = normalizeHandle(rawName);
    const handle = await Handle.findOne({ where: { name } });
    if (!handle) throw new HTTPError("Nobody owns that handle. Claim it instead", 404);
    if (handle.owner_id === buyer_id) throw new HTTPError("You already own that handle", 400);
    const offered = await ownedHandle(buyer_id, body.offer);
    await assertTradeRoom(buyer_id);
    const trade = await createTrade("swap", handle, buyer_id, { offered_handle: offered.name });
    const buyer = await User.findOneOrFail({ where: { id: buyer_id } });
    await notify(
        handle.owner_id,
        `${displayName(buyer)} wants to swap their handle **@${offered.name}** for your handle **@${handle.name}**. Accept or decline it in User Settings > Handles.`,
    );
    return trade;
}

async function transfer(name: string, to: string, source: HandleSource) {
    await Handle.update({ name }, { owner_id: to, source, acquired_at: new Date(), price: null, price_currency: null, listed_at: null });
}

export async function respondToTrade(user_id: string, trade_id: string, action: unknown) {
    const trade = await HandleTrade.findOne({ where: { id: trade_id } });
    if (!trade || (trade.seller_id !== user_id && trade.buyer_id !== user_id)) throw new HTTPError("Unknown offer", 404);
    if (trade.status !== "pending") throw new HTTPError(`That offer was already ${trade.status}`, 409);
    if (action === "cancel") {
        if (trade.buyer_id !== user_id) throw new HTTPError("Only the person who made the offer can cancel it", 403);
        await HandleTrade.update({ id: trade.id }, { status: "cancelled", resolved_at: new Date() });
        return HandleTrade.findOneOrFail({ where: { id: trade.id } });
    }
    if (action !== "accept" && action !== "decline") throw new HTTPError("action must be accept, decline or cancel", 400);
    if (trade.seller_id !== user_id) throw new HTTPError("Only the handle's owner can answer this offer", 403);
    if (action === "decline") {
        await HandleTrade.update({ id: trade.id }, { status: "declined", resolved_at: new Date() });
        await notify(
            trade.buyer_id,
            trade.kind === "swap"
                ? `Your offer to swap **@${trade.offered_handle}** for **@${trade.handle}** was declined.`
                : `Your offer to buy **@${trade.handle}** was declined. If you already paid, message the seller.`,
        );
        return HandleTrade.findOneOrFail({ where: { id: trade.id } });
    }
    const handle = await Handle.findOne({ where: { name: trade.handle } });
    if (!handle || handle.owner_id !== trade.seller_id) {
        await HandleTrade.update({ id: trade.id }, { status: "expired", resolved_at: new Date() });
        throw new HTTPError("You don't own that handle anymore", 409);
    }
    if (trade.kind === "swap") {
        const offered = await Handle.findOne({ where: { name: trade.offered_handle ?? "" } });
        if (!offered || offered.owner_id !== trade.buyer_id) {
            await HandleTrade.update({ id: trade.id }, { status: "expired", resolved_at: new Date() });
            throw new HTTPError("They don't own the handle they offered anymore", 409);
        }
        await transfer(handle.name, trade.buyer_id, "swap");
        await transfer(offered.name, trade.seller_id, "swap");
        await HandleTrade.update({ id: trade.id }, { status: "completed", resolved_at: new Date() });
        await closeTradesFor([handle.name, offered.name], trade.id);
        const [seller, buyer] = await Promise.all([User.findOne({ where: { id: trade.seller_id } }), User.findOne({ where: { id: trade.buyer_id } })]);
        const sellerUsedIt = seller?.username === handle.name;
        const buyerUsedIt = buyer?.username === offered.name;
        if (sellerUsedIt && buyerUsedIt && seller) await setUsername(seller, await fallbackUsername(seller));
        if (buyerUsedIt && buyer) await setUsername(buyer, handle.name);
        if (sellerUsedIt && seller) await setUsername(seller, offered.name);
        await notify(
            trade.buyer_id,
            `Your swap went through. You now own **@${handle.name}**${buyerUsedIt ? " and it's your username" : ". Switch to it in User Settings > Handles"}.`,
        );
    } else {
        await transfer(handle.name, trade.buyer_id, "purchase");
        await HandleTrade.update({ id: trade.id }, { status: "completed", resolved_at: new Date() });
        await closeTradesFor([handle.name], trade.id);
        await loseHandle(trade.seller_id, handle.name);
        await notify(trade.buyer_id, `The seller confirmed your payment. You now own **@${handle.name}**. Switch to it in User Settings > Handles.`);
    }
    return HandleTrade.findOneOrFail({ where: { id: trade.id } });
}

export async function sellerWallet(rawName: unknown) {
    const name = normalizeHandle(rawName);
    const handle = await Handle.findOne({ where: { name } });
    if (!handle?.listed_at || !handle.price || !handle.price_currency) throw new HTTPError("That handle isn't for sale", 404);
    const wallet = await CryptoWallet.findOne({ where: { user_id: handle.owner_id, currency: handle.price_currency } });
    if (!wallet) throw new HTTPError("The seller has no wallet for that currency anymore", 404);
    const currency = findCurrency(handle.price_currency);
    return {
        name,
        currency: handle.price_currency,
        price: handle.price,
        usd: usdValue(await usdRates(), handle.price_currency, handle.price),
        address: wallet.address,
        address_url: currency ? currency.addressUrl + wallet.address : null,
    };
}

export async function adminListHandles(query: { q?: unknown; limit?: unknown; offset?: unknown }) {
    const limit = Math.min(Math.max(Number(query.limit) || 50, 1), 100);
    const offset = Math.max(Number(query.offset) || 0, 0);
    const search = normalizeHandle(query.q).replace(/[%_\\]/g, "");
    const builder = Handle.createQueryBuilder("h").orderBy("h.acquired_at", "DESC").take(limit).skip(offset);
    if (search) builder.where("h.name LIKE :q", { q: `%${search}%` });
    const [handles, total] = await builder.getManyAndCount();
    const [owners, rates, trades] = await Promise.all([
        usersById(handles.map((handle) => handle.owner_id)),
        usdRates(),
        HandleTrade.find({ order: { created_at: "DESC" }, take: 50 }),
    ]);
    const usernames = new Map([...owners.values()].map((user) => [user.id, user.username]));
    return {
        total,
        handles: handles.map((handle) => ({
            name: handle.name,
            owner: publicUser(owners.get(handle.owner_id)) ?? { id: handle.owner_id },
            active: usernames.get(handle.owner_id) === handle.name,
            source: handle.source,
            acquired_at: handle.acquired_at.toISOString(),
            listing: listingOf(handle, rates),
        })),
        trades: await describeTrades(trades, rates),
        pending: await HandleTrade.count({ where: { status: "pending" } }),
    };
}

export async function adminTakeHandle(rawName: unknown) {
    const name = normalizeHandle(rawName);
    const handle = await Handle.findOne({ where: { name } });
    if (!handle) throw new HTTPError("Nobody owns that handle", 404);
    await Handle.delete({ name });
    await closeTradesFor([name]);
    await loseHandle(handle.owner_id, name);
    await notify(handle.owner_id, `Staff took back your handle **@${name}**.`);
}

export async function adminGiveHandle(rawName: unknown, user_id: unknown) {
    const name = normalizeHandle(rawName);
    validateHandle(name);
    if (typeof user_id !== "string" || !(await User.findOne({ where: { id: user_id }, select: { id: true } }))) throw new HTTPError("Unknown user", 404);
    const handle = await Handle.findOne({ where: { name } });
    if (handle?.owner_id === user_id) return;
    const usedBy = await User.findOne({ where: { username: name }, select: { id: true, username: true } });
    if (usedBy && usedBy.id !== user_id && usedBy.id !== handle?.owner_id) throw new HTTPError(`Someone without the handle is using @${name} as their username`, 409);
    if (handle) {
        await transfer(name, user_id, "grant");
        await closeTradesFor([name]);
        await loseHandle(handle.owner_id, name);
        await notify(handle.owner_id, `Staff moved your handle **@${name}** to someone else.`);
    } else await Handle.create({ name, owner_id: user_id, source: "grant", acquired_at: new Date(), price: null, price_currency: null, listed_at: null }).save();
    await notify(user_id, `Staff gave you the handle **@${name}**. Switch to it in User Settings > Handles.`);
}

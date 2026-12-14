const RATE_TTL_MS = 60_000;
const QUOTE_TTL_MS = 30 * 60_000;
const FETCH_TIMEOUT_MS = 5_000;

type Source = { url: string; read: (body: unknown) => unknown };

const SOURCES: Source[] = [
    { url: "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd", read: (body) => (body as { solana?: { usd?: unknown } })?.solana?.usd },
    { url: "https://api.coinbase.com/v2/prices/SOL-USD/spot", read: (body) => (body as { data?: { amount?: unknown } })?.data?.amount },
    { url: "https://api.kraken.com/0/public/Ticker?pair=SOLUSD", read: (body) => (body as { result?: { SOLUSD?: { c?: unknown[] } } })?.result?.SOLUSD?.c?.[0] },
];

let cached: { usd: number; at: number } | null = null;
let inflight: Promise<number | null> | null = null;
const issued = new Map<string, number>();

async function fetchRate(fetcher: typeof fetch) {
    for (const source of SOURCES) {
        try {
            const response = await fetcher(source.url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { accept: "application/json" } });
            if (!response.ok) continue;
            const usd = Number(source.read(await response.json()));
            if (Number.isFinite(usd) && usd > 0) return usd;
        } catch {}
    }
    return null;
}

export async function solUsdRate(fetcher: typeof fetch = fetch, now = Date.now()) {
    if (cached && now - cached.at < RATE_TTL_MS) return cached.usd;
    inflight ??= fetchRate(fetcher).finally(() => {
        inflight = null;
    });
    const usd = await inflight;
    if (usd) cached = { usd, at: now };
    return usd ?? cached?.usd ?? null;
}

export const solForUsd = (usd: number, rate: number) => (Math.ceil((usd / rate) * 10_000) / 10_000).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");

const prune = (now: number) => {
    for (const [amount, at] of issued) if (now - at > QUOTE_TTL_MS) issued.delete(amount);
};

export async function quoteSol(usd: number, fetcher: typeof fetch = fetch, now = Date.now()) {
    const rate = await solUsdRate(fetcher, now);
    if (!rate) return null;
    const amount = solForUsd(usd, rate);
    prune(now);
    issued.set(amount, now);
    return { amount_sol: amount, sol_usd: rate.toFixed(2) };
}

export const isRecentQuote = (amount: string, now = Date.now()) => {
    prune(now);
    return issued.has(amount);
};

export const resetSolPrice = () => {
    cached = null;
    inflight = null;
    issued.clear();
};

import { Config } from "./Config";

const tenureScale = () => Math.max(1, Number(Config.get().defaults.user.premiumTenureScale) || 1);

export const effectivePremiumSince = (since: Date | string | null | undefined, now = Date.now()) =>
    since ? new Date(now - (now - new Date(since).getTime()) * tenureScale()) : null;

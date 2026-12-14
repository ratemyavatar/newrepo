import { Config } from "./Config";

const tenureScale = () => Math.max(1, Number(Config.get().defaults.user.premiumTenureScale) || 1);

export const storedPremiumSince = (shown: Date, now = Date.now()) => new Date(now - Math.max(0, now - shown.getTime()) / tenureScale());

export const effectivePremiumSince = (since: Date | string | null | undefined, now = Date.now()) =>
    since ? new Date(now - (now - new Date(since).getTime()) * tenureScale()) : null;

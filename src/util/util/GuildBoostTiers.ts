export const GUILD_BOOST_TIERS = [
    { boosts: 0, features: [] as string[], emoji: 0, sticker: 0, sound: 0 },
    { boosts: 2, features: ["ANIMATED_ICON", "INVITE_SPLASH", "AUDIO_BITRATE_128_KBPS"], emoji: 50, sticker: 10, sound: 16 },
    { boosts: 7, features: ["BANNER", "ROLE_ICONS", "AUDIO_BITRATE_256_KBPS", "VIDEO_QUALITY_1080_60FPS", "MAX_FILE_SIZE_50_MB"], emoji: 100, sticker: 25, sound: 28 },
    { boosts: 14, features: ["ANIMATED_BANNER", "VANITY_URL", "AUDIO_BITRATE_384_KBPS", "MAX_FILE_SIZE_100_MB"], emoji: 200, sticker: 55, sound: 40 },
];

export const GUILD_BOOST_LEVEL_FEATURES = [...new Set(GUILD_BOOST_TIERS.flatMap((tier) => tier.features)), "PREMIUM_TIER_3_OVERRIDE"];

export const BASE_EMOJI_SLOTS = 50;
export const BASE_STICKER_SLOTS = 5;

export const guildBoostTier = (boosts: number) => GUILD_BOOST_TIERS.reduce((tier, entry, index) => (boosts >= entry.boosts ? index : tier), 0);

export const guildBoostFeatures = (tier: number) => GUILD_BOOST_TIERS.slice(0, tier + 1).flatMap((entry) => entry.features);

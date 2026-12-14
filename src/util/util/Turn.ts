import crypto from "node:crypto";

export interface VoiceStateRequest {
    guild_id?: string | null;
    channel_id?: string | null;
    self_mute: boolean;
    self_deaf: boolean;
    self_video?: boolean;
}

let generatedSecret: string | undefined;

export const turnSecret = () => process.env.TURN_SECRET || (generatedSecret ??= crypto.randomBytes(32).toString("base64url"));

export const turnSettings = (env: NodeJS.ProcessEnv = process.env) => {
    const port = env.TURN_PORT === undefined || env.TURN_PORT === "" ? 3478 : Number(env.TURN_PORT);
    const host = (env.TURN_PUBLIC_IP || env.WRTC_PUBLIC_IP || "127.0.0.1").trim();
    const ttl = env.TURN_CREDENTIAL_TTL ? Number(env.TURN_CREDENTIAL_TTL) : 12 * 60 * 60;
    const shared = !!env.TURN_SECRET || !!env.PION_SFU_BIN;
    const enabled = Number.isInteger(port) && port > 0 && port <= 65535 && shared && !!host;
    const allowPrivatePeers = env.TURN_ALLOW_PRIVATE_PEERS === "1" || env.TURN_ALLOW_PRIVATE_PEERS === "true";
    return { enabled, port, host, allowPrivatePeers, ttl: Number.isFinite(ttl) && ttl >= 60 ? Math.floor(ttl) : 12 * 60 * 60 };
};

import crypto from "node:crypto";
import net from "node:net";
import { NextFunction, Request, Response } from "express";
import { Config, JSONReplacer } from "@spacebar/util";

const TOKEN = /^ip-[0-9a-f]{16}$/;
const MAX_KNOWN = 200_000;
const known = new Map<string, string>();

export const hashIp = (ip: string) => {
    const token = `ip-${crypto.createHmac("sha256", Config.get().security.requestSignature).update(ip.toLowerCase()).digest("hex").slice(0, 16)}`;
    if (!known.has(token)) {
        if (known.size >= MAX_KNOWN) known.delete(known.keys().next().value as string);
        known.set(token, ip);
    }
    return token;
};

export const ipFromToken = (value: string) => (TOKEN.test(value) ? known.get(value) : undefined);

const hashOut = (value: unknown, depth = 0): unknown => {
    if (depth > 12) return value;
    if (typeof value === "string") return net.isIP(value) ? hashIp(value) : value;
    if (Array.isArray(value)) return value.map((item) => hashOut(item, depth + 1));
    if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
        const out: Record<string, unknown> = {};
        for (const [key, item] of Object.entries(value)) out[key] = hashOut(item, depth + 1);
        return out;
    }
    return value;
};

const resolveIn = (value: unknown, depth = 0): unknown => {
    if (depth > 12) return value;
    if (typeof value === "string") return ipFromToken(value.trim()) ?? value;
    if (Array.isArray(value)) return value.map((item) => resolveIn(item, depth + 1));
    if (value && typeof value === "object") {
        for (const [key, item] of Object.entries(value)) (value as Record<string, unknown>)[key] = resolveIn(item, depth + 1);
        return value;
    }
    return value;
};

export function adminIpHash(req: Request, res: Response, next: NextFunction) {
    if (!/^\/admin(\/|$)/.test(req.path)) return next();
    if (req.body && typeof req.body === "object") resolveIn(req.body);
    const query = resolveIn({ ...req.query });
    Object.defineProperty(req, "query", { value: query, configurable: true, writable: true, enumerable: true });
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
        const plain = body === undefined ? body : JSON.parse(JSON.stringify(body, JSONReplacer));
        return json(hashOut(plain));
    };
    next();
}

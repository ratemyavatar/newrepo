import { requestOrigin } from "@spacebar/util";
import { NextFunction, Request, Response } from "express";

const hostOf = (req: Request) => (req.headers.host ?? "").toLowerCase();

export const adminHost = (host: string) => (host.startsWith("admin.") ? host : `admin.${host.replace(/^www\./, "")}`);

export function AdminHost(req: Request, res: Response, next: NextFunction) {
    const host = hostOf(req);
    if (host.startsWith("admin.")) {
        if (req.path === "/") req.url = `/admin/${req.url.slice(1)}`;
        return next();
    }
    if ((req.method === "GET" || req.method === "HEAD") && /^\/admin\/?$/.test(req.path) && host) {
        const query = req.url.slice(req.path.length);
        return res.redirect(302, `${new URL(requestOrigin(req)).protocol}//${adminHost(host)}/${query}`);
    }
    next();
}

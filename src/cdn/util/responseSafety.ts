import { NextFunction, Request, Response } from "express";

export const CDN_CONTENT_SECURITY_POLICY = "sandbox; default-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'unsafe-inline'; frame-ancestors 'none'";

const INLINE_MEDIA_TYPE =
    /^(image\/(png|jpeg|gif|webp|avif|apng|bmp|x-icon|vnd\.microsoft\.icon)|video\/[\w.+-]+|audio\/[\w.+-]+|application\/json|application\/pdf|font\/[\w.+-]+|text\/plain)(;|$)/i;

export const safeMediaType = (mime: string | undefined | null) => (mime && INLINE_MEDIA_TYPE.test(mime) ? mime : "application/octet-stream");

export const hasUnsafePathSegment = (path: string) =>
    path.split("/").some((segment) => {
        let decoded: string;
        try {
            decoded = decodeURIComponent(segment);
        } catch {
            return true;
        }
        return decoded === "." || decoded === ".." || /[/\\\0]/.test(decoded);
    });

export function cdnResponseSafety(req: Request, res: Response, next: NextFunction) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", CDN_CONTENT_SECURITY_POLICY);
    if (hasUnsafePathSegment(req.originalUrl.split("?")[0])) return res.status(404).send("not found");
    next();
}

export function byteRange(header: string | undefined, size: number): { start: number; end: number } | "unsatisfiable" | null {
    const match = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
    if (!match || (!match[1] && !match[2])) return null;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || start > end) return "unsatisfiable";
    return { start, end };
}

export function cdnByteRanges(req: Request, res: Response, next: NextFunction) {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const send = res.send.bind(res);
    res.send = (body?: unknown) => {
        if (!Buffer.isBuffer(body) || res.statusCode !== 200) return send(body);
        res.setHeader("Accept-Ranges", "bytes");
        const range = byteRange(req.headers.range, body.length);
        if (range === "unsatisfiable") {
            res.status(416).setHeader("Content-Range", `bytes */${body.length}`);
            return send(Buffer.alloc(0));
        }
        if (!range) return send(body);
        res.status(206).setHeader("Content-Range", `bytes ${range.start}-${range.end}/${body.length}`);
        return send(body.subarray(range.start, range.end + 1));
    };
    next();
}

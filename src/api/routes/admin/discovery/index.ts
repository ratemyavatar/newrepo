import { Request, Response, Router } from "express";
import { In } from "typeorm";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { Categories, Guild } from "@spacebar/database";
import { isSqlite } from "@spacebar/database/Sql";
import { describeDiscoveryApplications, DISCOVERY_REVIEW_STATUSES } from "@spacebar/api/util/handlers/DiscoveryReview";

const router = Router({ mergeParams: true });

const reviewField = (key: string) => (isSqlite() ? `json_extract(g.discovery_metadata, '$.review.${key}')` : `(g.discovery_metadata->'review'->>'${key}')`);

router.get(
    "/",
    route({
        right: "MANAGE_GUILDS",
        spacebarOnly: true,
        description: "Servers that applied to be listed on Discovery. `status` is pending (default), approved, denied, withdrawn or all.",
        query: {
            status: { type: "string", required: false },
            limit: { type: "number", required: false },
            offset: { type: "number", required: false },
        },
    }),
    async (req: Request, res: Response) => {
        const status = String(req.query.status ?? "pending");
        if (status !== "all" && !DISCOVERY_REVIEW_STATUSES.includes(status as never)) throw new HTTPError("Unknown status", 400);
        const limit = Math.min(Math.max(Math.floor(Number(req.query.limit)) || 50, 1), 100);
        const offset = Math.min(Math.max(Math.floor(Number(req.query.offset)) || 0, 0), 10_000);
        const where = `g.federated_instance IS NULL AND ${reviewField("status")} IS NOT NULL${status === "all" ? "" : ` AND ${reviewField("status")} = $1`}`;
        const parameters = status === "all" ? [] : [status];
        const rows: { id: string }[] = await Guild.query(
            `SELECT g.id AS id FROM guilds g WHERE ${where} ORDER BY ${reviewField("requested_at")} DESC, g.id DESC LIMIT ${limit} OFFSET ${offset}`,
            parameters,
        );
        const [{ count }] = await Guild.query(`SELECT COUNT(*) AS count FROM guilds g WHERE ${where}`, parameters);
        const grouped: { status: string; count: number }[] = await Guild.query(
            `SELECT ${reviewField("status")} AS status, COUNT(*) AS count FROM guilds g WHERE g.federated_instance IS NULL AND ${reviewField("status")} IS NOT NULL GROUP BY ${reviewField("status")}`,
        );
        const ids = rows.map((row) => String(row.id));
        const guilds = ids.length ? await Guild.find({ where: { id: In(ids) } }) : [];
        const byId = new Map(guilds.map((guild) => [guild.id, guild]));
        res.json({
            applications: await describeDiscoveryApplications(
                ids.flatMap((id) => byId.get(id) ?? []),
                await Categories.find(),
            ),
            total: Number(count) || 0,
            counts: Object.fromEntries(DISCOVERY_REVIEW_STATUSES.map((key) => [key, Number(grouped.find((row) => row.status === key)?.count ?? 0)])),
        });
    },
);

export default router;

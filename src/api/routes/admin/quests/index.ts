import { Request, Response, Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { Quest } from "@spacebar/database";
import { AdminQuestBody, adminQuestResponse, createQuest } from "@spacebar/api/util";

const router = Router({ mergeParams: true });

router.get(
    "/",
    route({ right: "OPERATOR", spacebarOnly: true, description: "Every Quest, newest first, with how many people accepted, finished and claimed it" }),
    async (req: Request, res: Response) => {
        const quests = await Quest.find({ where: { deleted: false }, order: { created_at: "DESC" } });
        res.json({ quests: await Promise.all(quests.map(adminQuestResponse)) });
    },
);

router.post(
    "/",
    route({ right: "OPERATOR", spacebarOnly: true, description: "Create a Quest; it reaches people once it is published and its start date has passed" }),
    async (req: Request, res: Response) => {
        res.status(201).json(await adminQuestResponse(await createQuest((req.body ?? {}) as AdminQuestBody)));
    },
);

export default router;

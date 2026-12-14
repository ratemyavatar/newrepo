import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import { Quest } from "@spacebar/database";
import { AdminQuestBody, adminQuestResponse, deleteQuest, updateQuest } from "@spacebar/api/util";

const router = Router({ mergeParams: true });

const find = async (req: Request) => {
    const id = req.params.quest_id as string;
    const quest = /^\d{1,20}$/.test(id) ? await Quest.findOne({ where: { id, deleted: false } }) : null;
    if (!quest) throw new HTTPError("Unknown Quest", 404);
    return quest;
};

router.patch("/", route({ right: "OPERATOR", spacebarOnly: true, description: "Edit a Quest or publish it" }), async (req: Request, res: Response) => {
    res.json(await adminQuestResponse(await updateQuest(await find(req), (req.body ?? {}) as AdminQuestBody)));
});

router.delete("/", route({ right: "OPERATOR", spacebarOnly: true, description: "Delete a Quest and everyone's progress on it" }), async (req: Request, res: Response) => {
    await deleteQuest(await find(req));
    res.sendStatus(204);
});

export default router;

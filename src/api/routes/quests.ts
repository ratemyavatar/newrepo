import { Request, Response, Router } from "express";
import { HTTPError } from "lambert-server/HTTPError";
import { route } from "@spacebar/api/middlewares";
import {
    claimQuestReward,
    claimedQuests,
    dismissQuestContent,
    enrollQuest,
    findQuest,
    liveQuests,
    questConfigResponse,
    questDecision,
    questResponse,
    recordHeartbeat,
    recordVideoProgress,
} from "@spacebar/api/util";
import { QuestUserStatus } from "@spacebar/database";

const router = Router({ mergeParams: true });

const questId = (req: Request) => {
    const id = req.params.quest_id as string;
    if (!/^\d{1,20}$/.test(id)) throw new HTTPError("Unknown Quest", 404);
    return id;
};

router.get("/@me", route({}), async (req: Request, res: Response) => {
    res.json({
        quests: await liveQuests(req.user_id),
        excluded_quests: [],
        quest_enrollment_blocked_until: null,
        quest_access_suspended_until: null,
    });
});

router.get("/@me/claimed", route({}), async (req: Request, res: Response) => {
    res.json({ quests: await claimedQuests(req.user_id) });
});

router.get("/decision", route({}), async (req: Request, res: Response) => {
    res.json({
        request_id: null,
        quest: await questDecision(req.user_id),
        creative: null,
        ad_identifiers: null,
        ad_context: null,
        response_ttl_seconds: 300,
    });
});

router.get("/get-decisions", route({}), (req: Request, res: Response) => {
    res.json({ request_id: null, decisions: [] });
});

router.get("/earned-decision", route({}), (req: Request, res: Response) => {
    res.json({ quests: {}, response_ttl_seconds: 300, request_id: null });
});

router.get("/:quest_id", route({}), async (req: Request, res: Response) => {
    res.json(questConfigResponse(await findQuest(questId(req))));
});

router.get("/:quest_id/preview", route({ right: "OPERATOR" }), async (req: Request, res: Response) => {
    const quest = await findQuest(questId(req), { preview: true });
    res.json(questResponse(quest, await QuestUserStatus.findOne({ where: { user_id: req.user_id, quest_id: quest.id } }), true));
});

router.post("/:quest_id/enroll", route({}), async (req: Request, res: Response) => {
    res.json(await enrollQuest(req.user_id, questId(req)));
});

router.post("/:quest_id/video-progress", route({}), async (req: Request, res: Response) => {
    res.json(await recordVideoProgress(req.user_id, questId(req), Number((req.body as { timestamp?: unknown })?.timestamp)));
});

router.post("/:quest_id/heartbeat", route({}), async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { application_id?: unknown; terminal?: unknown };
    res.json(
        await recordHeartbeat(req.user_id, questId(req), {
            application_id: typeof body.application_id === "string" ? body.application_id : undefined,
            terminal: body.terminal === true,
        }),
    );
});

router.post("/:quest_id/claim-reward", route({}), async (req: Request, res: Response) => {
    res.json(await claimQuestReward(req.user_id, questId(req)));
});

router.get("/:quest_id/reward-code", route({}), () => {
    throw new HTTPError("This Quest has no reward code", 404);
});

router.post("/:quest_id/dismissible-content/:content/dismiss", route({}), async (req: Request, res: Response) => {
    res.json(await dismissQuestContent(req.user_id, questId(req), Number(req.params.content)));
});

export default router;

import { Router } from "express";
import { route } from "@spacebar/api/middlewares";
import { Config } from "@spacebar/util";
import { GifProviderManager } from "@spacebar/integrations/gifs";
const router = Router({ mergeParams: true });
router.get("/", route({}), (_req, res) => {
    const providers = GifProviderManager.getProviders() as Record<string, { available?: boolean }>;
    const configured = Config.get().integrations.gifs.defaultProvider;
    const available = Object.entries(providers)
        .filter(([, provider]) => provider?.available)
        .map(([name]) => name);
    res.json({
        defaultProvider: available.includes(configured) ? configured : (available[0] ?? configured),
        providers,
    });
});
export default router;

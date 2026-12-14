import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { React, RestAPI, UserStore, useEffect, useState } from "@webpack/common";

import { FosscordAuthor } from "../fosscordCore/shared";
import { openBadgeStore } from "./badgeStore";

type Jsx = (type: unknown, props: Record<string, unknown>) => React.ReactElement;
type Icons = Record<string, unknown>;

const ShieldIcons = findByPropsLazy("ShieldUserIcon") as Icons;
const StarIcons = findByPropsLazy("StarIcon") as Icons;

const access = new Map<string, Promise<boolean>>();

const isAdmin = () => {
    const id = UserStore.getCurrentUser()?.id;
    if (!id) return Promise.resolve(false);
    if (!access.has(id))
        access.set(
            id,
            RestAPI.get({ url: "/users/@me/admin-access" })
                .then((res: { body?: { admin?: boolean } }) => !!res.body?.admin)
                .catch(() => {
                    access.delete(id);
                    return false;
                }),
        );
    return access.get(id)!;
};

const adminUrl = () => `${location.protocol}//admin.${location.host.replace(/^(?:admin|www)\./, "")}/`;

function AdminItem({ jsx, item, icons, close }: { jsx: Jsx; item: unknown; icons: Icons; close: () => void }) {
    const [admin, setAdmin] = useState(false);
    useEffect(() => {
        let live = true;
        isAdmin().then((value) => live && setAdmin(value));
        return () => {
            live = false;
        };
    }, []);
    if (!admin) return null;
    return jsx(item, {
        action: "OPEN_ADMIN_PANEL",
        icon: ShieldIcons.ShieldUserIcon ?? icons.UserCircleIcon,
        label: "Admin Panel",
        onClick: () => {
            close();
            window.open(adminUrl(), "_blank", "noopener");
        },
    });
}

function BadgeStoreItem({ jsx, item, icons, close }: { jsx: Jsx; item: unknown; icons: Icons; close: () => void }) {
    return jsx(item, {
        action: "OPEN_BADGE_STORE",
        icon: StarIcons.StarIcon ?? icons.UserCircleIcon,
        label: "Buy a Custom Badge",
        onClick: () => {
            close();
            openBadgeStore();
        },
    });
}

export default definePlugin({
    name: "FosscordAdminButton",
    description: "Adds a Custom Badge tab to the Shop, Buy a Custom Badge and, for accounts that can open the admin panel, Admin Panel above Switch Accounts in your account menu.",
    authors: [FosscordAuthor],
    required: true,

    withAdmin(jsx: Jsx, item: unknown, icons: Icons, close: () => void, original: React.ReactElement) {
        return jsx(React.Fragment, {
            children: [
                jsx(BadgeStoreItem, { key: "badge-store", jsx, item, icons, close }),
                jsx(AdminItem, { key: "admin", jsx, item, icons, close }),
                React.cloneElement(original, { key: "switch-accounts" }),
            ],
        });
    },

    badgeTab() {
        return { type: "page", key: "fosscord_custom_badge", text: "Custom Badge", onClick: () => openBadgeStore() };
    },

    patches: [
        {
            find: ".GAME_SERVERS),onClick:",
            replacement: {
                match: /(\{type:"page",key:\i\.\i\.ORBS,text:[^{}]+?onClick:\(\)=>\i\(\i\.\i\.ORBS\)\})\]/,
                replace: "$1,$self.badgeTab()]",
            },
        },
        {
            find: 'action:"PRESS_SWITCH_ACCOUNTS"',
            replacement: {
                match: /(\i)=(\(0,(\i)\.jsx\)\((\i),\{action:"PRESS_SWITCH_ACCOUNTS",icon:(\i)\.\i,label:[^{}]{0,80}?,onClick:\(\)=>\{(\i)\(\),[\s\S]{0,300}?children:\i\}\)\}\}\))(?=,\i=)/,
                replace: "$1=$self.withAdmin($3.jsx,$4,$5,$6,$2)",
            },
        },
    ],
});

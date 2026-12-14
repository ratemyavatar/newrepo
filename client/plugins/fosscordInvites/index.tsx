import definePlugin, { StartAt } from "@utils/types";
import { RestAPI, useEffect, useState } from "@webpack/common";

import { FosscordAuthor } from "../fosscordCore/shared";
import managedStyle from "./style.css?managed";

type Lookup = { invite_only: boolean; code: string | null; valid: boolean; inviter: { username: string; global_name: string | null } | null };
const siteName = (): string => (window as { GLOBAL_ENV?: { INSTANCE_NAME?: string } }).GLOBAL_ENV?.INSTANCE_NAME || "Gacord";

const STORAGE_KEY = "fosscordInstanceInvite";
const PARAM = "instance_invite";
const CODE = /^[A-Za-z0-9]{6,32}$/;

let signupCode = "";

const readStoredCode = () => {
    try {
        return sessionStorage.getItem(STORAGE_KEY) ?? "";
    } catch {
        return "";
    }
};

const storeCode = (code: string) => {
    signupCode = code;
    try {
        if (code) sessionStorage.setItem(STORAGE_KEY, code);
        else sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
};

function SignupInvite() {
    const [code, setCode] = useState(signupCode);
    const [lookup, setLookup] = useState<Lookup | null>(null);
    useEffect(() => {
        storeCode(code.trim());
        const timer = setTimeout(
            () => {
                const trimmed = code.trim();
                RestAPI.get({ url: "/auth/instance-invite", query: CODE.test(trimmed) ? { code: trimmed } : {} })
                    .then(({ body }: { body: Lookup }) => setLookup(body))
                    .catch(() => setLookup(null));
            },
            lookup ? 400 : 0,
        );
        return () => clearTimeout(timer);
    }, [code]);
    if (!lookup || (!lookup.invite_only && !code.trim())) return null;
    const trimmed = code.trim();
    const status = !trimmed
        ? `${siteName()} is invite-only. Paste the code from your invite link.`
        : !CODE.test(trimmed) || (lookup.code === trimmed && !lookup.valid)
          ? "This invite is invalid, expired or used up. Ask for a new invite link."
          : lookup.code === trimmed && lookup.inviter
            ? `Invited by ${lookup.inviter.global_name || lookup.inviter.username}.`
            : lookup.code === trimmed
              ? "This invite works."
              : "Checking invite…";
    const invalid = !!trimmed && (!CODE.test(trimmed) || (lookup.code === trimmed && !lookup.valid));
    return (
        <section className="fosscord-invite-signup" aria-label="Invite">
            <label className="fosscord-invite-signup-label" htmlFor="fosscord-invite-code">
                Invite code <span>{lookup.invite_only ? "Required" : "Optional"}</span>
            </label>
            <input
                id="fosscord-invite-code"
                className="fosscord-invite-input"
                autoComplete="off"
                spellCheck={false}
                value={code}
                aria-invalid={invalid}
                aria-describedby="fosscord-invite-status"
                onChange={(event) => setCode(event.currentTarget.value)}
                onKeyDown={(event) => {
                    if (event.key === "Enter") event.preventDefault();
                }}
            />
            <p id="fosscord-invite-status" className="fosscord-invite-signup-status" role="status" data-invalid={invalid}>
                {status}
            </p>
        </section>
    );
}

export default definePlugin({
    name: "FosscordInvites",
    description: "Carries instance invite links through signup.",
    authors: [FosscordAuthor],
    required: true,
    startAt: StartAt.DOMContentLoaded,
    managedStyle,
    renderSignupInvite: () => <SignupInvite key="fosscord-invite-signup" />,
    takeInvite: () => (CODE.test(signupCode) ? signupCode : undefined),
    patches: [
        {
            find: "REGISTER_PROMO_EMAIL_CHECKBOX_WEB",
            replacement: [
                {
                    match: /\(0,\i\.jsx\)\(\i,\{consent:\i,consentRequired:\i,onConsentChange:\i\}\)/g,
                    replace: "$self.renderSignupInvite(),$&",
                },
                {
                    match: /url:\i\.\i\.REGISTER,body:\{/,
                    replace: "$&instance_invite:$self.takeInvite(),",
                },
            ],
        },
    ],
    start() {
        const fromUrl = new URLSearchParams(location.search).get(PARAM)?.trim() ?? "";
        storeCode(CODE.test(fromUrl) ? fromUrl : readStoredCode());
    },
});

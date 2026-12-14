import { Role } from "@spacebar/database";
import { emitEvent, GuildRoleUpdateEvent } from "@spacebar/util";
import { EntityManager } from "typeorm";

export type RolePlacement = { id: string; position: number };

const byRank = (a: Role, b: Role) => a.position - b.position || (BigInt(b.id) > BigInt(a.id) ? 1 : BigInt(b.id) < BigInt(a.id) ? -1 : 0);

export function orderRoles(roles: Role[], placements: RolePlacement[] = []) {
    const total = roles.length;
    const wanted = new Map(placements.map((placement) => [placement.id, Math.min(Math.max(1, Math.trunc(placement.position)), Math.max(total, 1))]));
    const placed = roles.filter((role) => wanted.has(role.id)).sort((a, b) => wanted.get(a.id)! - wanted.get(b.id)! || byRank(a, b));
    const others = roles.filter((role) => !wanted.has(role.id)).sort(byRank);
    const ordered: Role[] = [];
    for (let slot = 1; slot <= total; slot++) {
        const next = placed[0];
        if (next && (wanted.get(next.id)! <= slot || !others.length)) ordered.push(placed.shift()!);
        else ordered.push(others.shift()!);
    }
    return ordered;
}

export async function arrangeRoles(guild_id: string, placements: RolePlacement[] = [], options: { manager?: EntityManager; silent?: string[] } = {}) {
    const repository = options.manager?.getRepository(Role) ?? Role.getRepository();
    const roles = (await repository.find({ where: { guild_id } })).filter((role) => role.id !== guild_id);
    const changed: Role[] = [];
    orderRoles(roles, placements).forEach((role, index) => {
        if (role.position === index + 1) return;
        role.position = index + 1;
        changed.push(role);
    });
    for (const role of changed) await repository.update({ id: role.id, guild_id }, { position: role.position });
    const silent = new Set(options.silent ?? []);
    await Promise.all(
        changed.filter((role) => !silent.has(role.id)).map((role) => emitEvent({ event: "GUILD_ROLE_UPDATE", guild_id, data: { guild_id, role } } satisfies GuildRoleUpdateEvent)),
    );
    return { roles, changed };
}

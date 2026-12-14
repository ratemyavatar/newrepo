import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseClass } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "premium_guild_slots",
})
@Index("IDX_premium_guild_slots_user", ["user_id"])
@Index("IDX_premium_guild_slots_guild", ["guild_id"])
export class PremiumGuildSlot extends BaseClass {
    @Column()
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_premium_guild_slot_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column()
    subscription_id: string;

    @Column({ type: "varchar", nullable: true })
    guild_id: string | null;

    @Column({ type: "varchar", nullable: true })
    boost_id: string | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    boosted_at: Date | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    cooldown_ends_at: Date | null;

    @Column({ default: false })
    canceled: boolean;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;
}

import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseClass } from "./BaseClass";
import { Quest } from "./Quest";
import { User } from "./User";

export interface QuestTaskProgress {
    event_name: string;
    value: number;
    updated_at: string;
    completed_at: string | null;
    heartbeat?: { last_beat_at: string; expires_at: string | null } | null;
}

@Entity({
    name: "quest_user_statuses",
})
@Index("IDX_quest_user_statuses_user_quest", ["user_id", "quest_id"], { unique: true })
export class QuestUserStatus extends BaseClass {
    @Column()
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_quest_user_status_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column()
    quest_id: string;

    @JoinColumn({ name: "quest_id", foreignKeyConstraintName: "FK_quest_user_status_quest_id" })
    @ManyToOne(() => Quest, { onDelete: "CASCADE" })
    quest: Quest;

    @Column({ type: "timestamp with time zone", nullable: true })
    enrolled_at: Date | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    completed_at: Date | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    claimed_at: Date | null;

    @Column({ type: "int", nullable: true })
    orb_quantity_claimed: number | null;

    @Column({ type: "int", default: 0 })
    dismissed_quest_content: number;

    @Column({ type: "simple-json" })
    progress: Record<string, QuestTaskProgress>;
}

import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "user_badge_stats",
})
export class UserBadgeStats extends BaseClassWithoutId {
    @PrimaryColumn({ type: "int8" })
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_user_badge_stats_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column({ type: "int", default: 0 })
    game_seconds: number;

    @Column({ type: "simple-json" })
    games: string[];

    @Column({ nullable: true, type: "varchar" })
    playing: string | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    playing_since: Date | null;

    @Column({ type: "int", default: 0 })
    stream_seconds: number;

    @Column({ type: "timestamp with time zone", nullable: true })
    streaming_since: Date | null;

    @Column({ default: false })
    stream_watched: boolean;
}

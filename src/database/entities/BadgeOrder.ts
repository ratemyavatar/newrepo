import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";
import { User } from "./User";

export type BadgeOrderStatus = "pending" | "approved" | "rejected";

@Entity({
    name: "badge_orders",
})
export class BadgeOrder extends BaseClassWithoutId {
    @PrimaryColumn({ type: "int8" })
    id: string;

    @Index("IDX_badge_orders_user_id")
    @Column({ type: "int8" })
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_badge_orders_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column({ type: "varchar" })
    description: string;

    @Column({ type: "varchar" })
    icon: string;

    @Column({ type: "varchar" })
    amount_sol: string;

    @Column({ type: "varchar", nullable: true })
    amount_usd: string | null;

    @Column({ type: "varchar" })
    address: string;

    @Column({ type: "varchar", nullable: true })
    tx_signature: string | null;

    @Index("IDX_badge_orders_status")
    @Column({ type: "varchar" })
    status: BadgeOrderStatus;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;

    @Column({ type: "timestamp with time zone", nullable: true })
    reviewed_at: Date | null;

    @Column({ type: "int8", nullable: true })
    reviewed_by: string | null;

    @Column({ type: "int8", nullable: true })
    badge_id: string | null;
}

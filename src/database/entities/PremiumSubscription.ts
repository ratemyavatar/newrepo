import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";
import { BaseClass } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "premium_subscriptions",
})
@Index("IDX_premium_subscriptions_user", ["user_id"])
export class PremiumSubscription extends BaseClass {
    @Column()
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_premium_subscription_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column()
    plan_id: string;

    @Column({ type: "int", default: 1 })
    status: number;

    @Column({ type: "int", default: 0 })
    boost_quantity: number;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;

    @Column({ type: "timestamp with time zone" })
    current_period_start: Date;

    @Column({ type: "timestamp with time zone" })
    current_period_end: Date;

    @Column({ type: "timestamp with time zone", nullable: true })
    canceled_at: Date | null;
}

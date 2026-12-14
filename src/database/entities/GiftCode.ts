import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "gift_codes",
})
export class GiftCode extends BaseClassWithoutId {
    @PrimaryColumn({ type: "varchar" })
    code: string;

    @Column({ type: "int8" })
    entitlement_id: string;

    @Column({ type: "int8" })
    sku_id: string;

    @Column({ type: "int8", nullable: true })
    subscription_plan_id: string | null;

    @Index("IDX_gift_codes_user_id")
    @Column({ type: "int8" })
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_gift_codes_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column({ type: "int", nullable: true })
    gift_style: number | null;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;

    @Column({ type: "int8", nullable: true })
    redeemed_by: string | null;

    @Column({ type: "timestamp with time zone", nullable: true })
    redeemed_at: Date | null;

    @Column({ type: "boolean", default: false })
    revoked: boolean;
}

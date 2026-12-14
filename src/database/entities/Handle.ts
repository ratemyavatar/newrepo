import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";
import { User } from "./User";

export type HandleSource = "claim" | "purchase" | "swap" | "grant";

@Entity({
    name: "handles",
})
export class Handle extends BaseClassWithoutId {
    @PrimaryColumn({ type: "varchar" })
    name: string;

    @Index("IDX_handles_owner_id")
    @Column({ type: "int8" })
    owner_id: string;

    @JoinColumn({ name: "owner_id", foreignKeyConstraintName: "FK_handles_owner_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    owner: User;

    @Column({ type: "varchar" })
    source: HandleSource;

    @Column({ type: "timestamp with time zone" })
    acquired_at: Date;

    @Column({ type: "varchar", nullable: true })
    price: string | null;

    @Column({ type: "varchar", nullable: true })
    price_currency: string | null;

    @Index("IDX_handles_listed_at")
    @Column({ type: "timestamp with time zone", nullable: true })
    listed_at: Date | null;
}

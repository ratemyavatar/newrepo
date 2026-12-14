import { Column, Entity, Index, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";

export type HandleTradeKind = "purchase" | "swap";
export type HandleTradeStatus = "pending" | "completed" | "declined" | "cancelled" | "expired";

@Entity({
    name: "handle_trades",
})
export class HandleTrade extends BaseClassWithoutId {
    @PrimaryColumn({ type: "int8" })
    id: string;

    @Column({ type: "varchar" })
    kind: HandleTradeKind;

    @Index("IDX_handle_trades_handle")
    @Column({ type: "varchar" })
    handle: string;

    @Index("IDX_handle_trades_seller_id")
    @Column({ type: "int8" })
    seller_id: string;

    @Index("IDX_handle_trades_buyer_id")
    @Column({ type: "int8" })
    buyer_id: string;

    @Column({ type: "varchar", nullable: true })
    offered_handle: string | null;

    @Column({ type: "varchar", nullable: true })
    currency: string | null;

    @Column({ type: "varchar", nullable: true })
    amount: string | null;

    @Column({ type: "varchar", nullable: true })
    address: string | null;

    @Column({ type: "varchar", nullable: true })
    tx_hash: string | null;

    @Index("IDX_handle_trades_status")
    @Column({ type: "varchar" })
    status: HandleTradeStatus;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;

    @Column({ type: "timestamp with time zone", nullable: true })
    resolved_at: Date | null;
}

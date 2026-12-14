import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { BaseClassWithoutId } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "crypto_wallets",
})
@Index("IDX_crypto_wallets_user_currency", ["user_id", "currency"], { unique: true })
export class CryptoWallet extends BaseClassWithoutId {
    @PrimaryColumn({ type: "int8" })
    id: string;

    @Column({ type: "int8" })
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_crypto_wallets_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column({ type: "varchar" })
    currency: string;

    @Column({ type: "varchar" })
    address: string;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;
}

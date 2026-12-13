import { Column, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { BaseClass } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "wishlist_items",
})
@Unique("UQ_wishlist_item_user_sku", ["user_id", "sku_id"])
export class WishlistItem extends BaseClass {
    @Column()
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_wishlist_item_user_id" })
    @ManyToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column()
    sku_id: string;

    @Column({ type: "int", default: 0 })
    position: number;

    @Column({ type: "timestamp with time zone", default: () => "now()" })
    added_at: Date;
}

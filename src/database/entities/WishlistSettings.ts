import { Column, Entity, JoinColumn, OneToOne } from "typeorm";
import { BaseClass } from "./BaseClass";
import { User } from "./User";

@Entity({
    name: "wishlist_settings",
})
export class WishlistSettings extends BaseClass {
    @Column()
    user_id: string;

    @JoinColumn({ name: "user_id", foreignKeyConstraintName: "FK_wishlist_settings_user_id" })
    @OneToOne(() => User, { onDelete: "CASCADE" })
    user: User;

    @Column({ type: "int", default: 1 })
    visibility: number;
}

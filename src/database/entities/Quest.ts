import { Column, Entity } from "typeorm";
import { BaseClass } from "./BaseClass";

@Entity({
    name: "quests",
})
export class Quest extends BaseClass {
    @Column({ type: "simple-json" })
    config: Record<string, unknown>;

    @Column({ default: false })
    published: boolean;

    @Column({ default: false })
    deleted: boolean;

    @Column({ type: "timestamp with time zone" })
    created_at: Date;

    @Column({ type: "timestamp with time zone" })
    updated_at: Date;
}

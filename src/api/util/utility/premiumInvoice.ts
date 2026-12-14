import { Snowflake } from "@spacebar/util";
import { addPeriod, findPlan } from "./premium";

export const invoicePreview = (plan_id: string, start = new Date()) => {
    const plan = findPlan(plan_id);
    const end = plan ? addPeriod(start, plan) : start;
    return {
        id: Snowflake.generate(),
        invoice_items: [
            {
                id: Snowflake.generate(),
                amount: 0,
                discounts: [],
                plan_id,
                subscription_plan_id: plan_id,
                subscription_plan_price: 0,
                plan_price: 0,
                proration: false,
                quantity: 1,
                tenant_metadata: {},
            },
        ],
        total: 0,
        subtotal: 0,
        tax: 0,
        tax_inclusive: true,
        currency: "usd",
        subscription_period_start: start.toISOString(),
        subscription_period_end: end.toISOString(),
        applied_discount_ids: [],
        applied_user_discounts: {},
    };
};

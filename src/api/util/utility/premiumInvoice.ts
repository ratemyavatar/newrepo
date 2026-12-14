import { Snowflake } from "@spacebar/util";
import { addPeriod, checkoutContext, findPlan } from "./premium";

type InvoiceItem = { plan_id?: string; quantity?: number };

export const invoicePreview = (items: InvoiceItem[] | string, start = new Date()) => {
    const list = (typeof items === "string" ? [{ plan_id: items }] : items).filter((item) => item.plan_id);
    const plan = list.map((item) => findPlan(item.plan_id!)).find(Boolean);
    const end = plan ? addPeriod(start, plan) : start;
    return {
        id: Snowflake.generate(),
        invoice_items: (list.length ? list : [{ plan_id: "" }]).map(({ plan_id = "", quantity = 1 }) => ({
            id: Snowflake.generate(),
            amount: 0,
            discounts: [],
            plan_id,
            subscription_plan_id: plan_id,
            subscription_plan_price: 0,
            plan_price: 0,
            proration: false,
            quantity,
            tenant_metadata: {},
        })),
        total: 0,
        subtotal: 0,
        tax: 0,
        tax_inclusive: true,
        currency: "usd",
        subscription_period_start: start.toISOString(),
        subscription_period_end: end.toISOString(),
        applied_discount_ids: [],
        applied_user_discounts: {},
        checkout_context: checkoutContext(),
    };
};

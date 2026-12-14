const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const load = (file, imports = {}, globals = {}) => {
    const module = { exports: {} };
    const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.React,
        },
    }).outputText;
    vm.runInNewContext(js, {
        module,
        exports: module.exports,
        require: (name) => {
            if (!(name in imports)) throw Error(name);
            return imports[name];
        },
        ...globals,
    });
    return module.exports;
};
const utilities = () =>
    load("src/api/util/utility/profile.ts", {
        "@spacebar/database": {},
        "@spacebar/util": {},
        "@spacebar/schemas": {},
    });

test("subscription badges are removed without hiding ordinary admin or pride badges", () => {
    const { isSubscriptionBadge } = utilities();
    for (const id of ["premium", "premium_tenure_12_month_v2", "nitro", "subscriber", "guild_booster"]) assert.equal(isSubscriptionBadge({ id, icon: "generic" }), true);
    assert.equal(isSubscriptionBadge({ id: "numeric", icon: "2ba85e8026a8614b640c2837bcdfe21b" }), true);
    assert.equal(isSubscriptionBadge({ id: "numeric", icon: "premium_tenure_72_month_v2" }), true);
    for (const id of ["operator", "premium-art-contest"]) assert.equal(isSubscriptionBadge({ id, icon: "custom_icon" }), false);
});

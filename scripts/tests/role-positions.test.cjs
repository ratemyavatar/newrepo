const assert = require("node:assert/strict");
const { test } = require("node:test");
const { orderRoles } = require("../../dist/api/util/utility/rolePositions");

const role = (id, position) => ({ id, position });
const names = (roles) => roles.map((r) => r.id);

test("ties rank the older role higher", () => {
    assert.deepEqual(names(orderRoles([role("30", 1), role("10", 1), role("20", 2)])), ["30", "10", "20"]);
});

test("a new role at position 1 goes to the bottom and keeps the rest in order", () => {
    assert.deepEqual(names(orderRoles([role("10", 1), role("20", 2), role("99", 1)], [{ id: "99", position: 1 }])), ["99", "10", "20"]);
});

test("moving a role puts it at the requested slot and shifts the rest", () => {
    const roles = [role("1", 1), role("2", 2), role("3", 3), role("4", 4)];
    assert.deepEqual(names(orderRoles(roles, [{ id: "1", position: 3 }])), ["2", "3", "1", "4"]);
    assert.deepEqual(names(orderRoles(roles, [{ id: "4", position: 1 }])), ["4", "1", "2", "3"]);
});

test("positions past the end are clamped and every role keeps a unique slot", () => {
    const roles = [role("1", 1), role("2", 1), role("3", 1)];
    const ordered = orderRoles(roles, [{ id: "1", position: 50 }]);
    assert.deepEqual(names(ordered), ["3", "2", "1"]);
    assert.equal(new Set(ordered).size, 3);
});

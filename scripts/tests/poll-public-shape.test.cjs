const assert = require("node:assert/strict");
const { test } = require("node:test");

test("public polls always carry allow_multiselect so the client can render them", () => {
    const { Message } = require("../../dist/database/entities/Message.js");
    const stored = {
        question: { text: "Q?" },
        answers: [
            { answer_id: 1, poll_media: { text: "a" } },
            { answer_id: 2, poll_media: { text: "b" } },
        ],
        expiry: new Date(Date.now() + 3600000),
        results: { is_finalized: false, answer_counts: [{ id: "1", count: 1, voters: ["u1"] }] },
    };
    const single = Message.publicPoll(stored, "u1");
    assert.equal(single.allow_multiselect, false);
    assert.equal(single.layout_type, 1);
    assert.deepEqual(single.results.answer_counts, [{ id: 1, count: 1, me_voted: true }]);
    assert.equal(Message.publicPoll({ ...stored, allow_multiselect: true }).allow_multiselect, true);
});

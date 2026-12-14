const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const dist = path.join(__dirname, "../../dist");
const built = fs.existsSync(path.join(dist, "cdn/util/responseSafety.js"));

test("byte ranges cover open, closed, suffix and unsatisfiable requests", { skip: !built && "build first" }, () => {
    const { byteRange } = require(path.join(dist, "cdn/util/responseSafety.js"));
    assert.deepEqual(byteRange("bytes=0-99", 1000), { start: 0, end: 99 });
    assert.deepEqual(byteRange("bytes=500-", 1000), { start: 500, end: 999 });
    assert.deepEqual(byteRange("bytes=-100", 1000), { start: 900, end: 999 });
    assert.deepEqual(byteRange("bytes=900-5000", 1000), { start: 900, end: 999 });
    assert.equal(byteRange("bytes=1000-", 1000), "unsatisfiable");
    assert.equal(byteRange("bytes=5-1", 1000), "unsatisfiable");
    assert.equal(byteRange(undefined, 1000), null);
    assert.equal(byteRange("bytes=0-1,5-9", 1000), null);
    assert.equal(byteRange("items=0-1", 1000), null);
});

test("quest videos read their length from the mp4 header", { skip: !built && "build first" }, () => {
    const { mp4Duration } = require(path.join(dist, "api/util/utility/questAdmin.js"));
    const box = (type, body) => Buffer.concat([Buffer.from([0, 0, 0, 0]), Buffer.from(type, "latin1"), body]);
    const sized = (type, body) => {
        const out = box(type, body);
        out.writeUInt32BE(out.length, 0);
        return out;
    };
    const mvhd = Buffer.alloc(100);
    mvhd.writeUInt32BE(1000, 12);
    mvhd.writeUInt32BE(21500, 16);
    const file = Buffer.concat([sized("ftyp", Buffer.alloc(8)), sized("moov", sized("mvhd", mvhd))]);
    assert.equal(mp4Duration(file), 21.5);
    assert.equal(mp4Duration(Buffer.from("not a video")), null);
});

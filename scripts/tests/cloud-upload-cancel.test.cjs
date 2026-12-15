const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const source = fs.readFileSync("src/api/util/handlers/CloudUploadCancel.ts", "utf8");
const ast = ts.createSourceFile("CloudUploadCancel.ts", source, ts.ScriptTarget.Latest, true);
const helper = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "cancelCloudUpload").getText(ast);

class HTTPError extends Error {
    constructor(message, code = 400) {
        super(message);
        this.code = code;
    }
}

function fixture() {
    const row = { userId: "101", uploadFilename: "201/CLOUD_101_batch/0/file name.txt" };
    const deleted = [];
    const module = { exports: {} };
    vm.runInNewContext(
        ts.transpileModule(`${helper}\nmodule.exports=cancelCloudUpload`, {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        }).outputText,
        {
            module,
            exports: module.exports,
            HTTPError,
            CloudAttachment: {
                findOne: async ({ where }) => (Object.entries(where).every(([key, value]) => row[key] === value) ? row : null),
            },
            deleteFile: async (path) => {
                deleted.push(path);
            },
        },
    );
    return { row, deleted, cancel: module.exports };
}

test("the uploader can cancel an unsent upload", async () => {
    const f = fixture();
    await f.cancel(f.row.uploadFilename, "101");
    assert.deepEqual(f.deleted, ["/attachments/201/CLOUD_101_batch/0/file%20name.txt"]);
});

test("someone else's upload, unknown uploads and odd paths are refused", async () => {
    const f = fixture();
    for (const [name, user] of [
        [f.row.uploadFilename, "102"],
        ["201/CLOUD_101_other/0/file.txt", "101"],
        ["201/CLOUD_101_batch/../file.txt", "101"],
        ["201/CLOUD_101_batch/0", "101"],
        [f.row.uploadFilename, ""],
    ])
        await assert.rejects(f.cancel(name, user), (error) => error.code === 404);
    assert.equal(f.deleted.length, 0);
});

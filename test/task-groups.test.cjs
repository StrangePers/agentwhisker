const test = require("node:test");
const assert = require("node:assert/strict");
const {groupTasks} = require("../src/task-groups.js");

test("groups explicit parent links, retains idle parents and surfaces nested waiting", () => {
    const rows = groupTasks([
        {id:"child", parentId:"middle", state:"waiting"},
        {id:"root", state:"idle"},
        {id:"middle", parentId:"root", state:"review"},
        {id:"orphan", parentId:"missing", state:"running"},
    ]);
    assert.deepEqual(rows.map(row => [row.id, row.children.map(child => child.id), row.waiting]),
        [["root", ["child", "middle"], 1], ["orphan", [], 0]]);
});

test("cyclic links leave tasks independently visible", () => {
    const rows = groupTasks([{id:"a", parentId:"b", state:"running"}, {id:"b", parentId:"a", state:"waiting"}]);
    assert.deepEqual(rows.map(row => row.id).sort(), ["a", "b"]);
});

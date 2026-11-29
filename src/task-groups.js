(() => {
    function groupTasks(sessions) {
        const byId = new Map(sessions.map(session => [session.id, session]));
        const groups = new Map();
        for (const session of sessions) {
            if (session.state === "idle") continue;
            let root = session;
            const visited = new Set([root.id]);
            while (byId.has(root.parentId)) {
                const parent = byId.get(root.parentId);
                if (visited.has(parent.id)) {
                    root = session;
                    break;
                }
                visited.add(parent.id);
                root = parent;
            }
            if (!groups.has(root.id)) groups.set(root.id, {...root, children: [], waiting: 0});
            const group = groups.get(root.id);
            if (root !== session) {
                group.children.push(session);
                group.waiting += Number(session.state === "waiting");
            }
        }
        const needsAnswer = row => row.state === "waiting" || row.waiting > 0;
        for (const group of groups.values()) {
            group.children.sort((a, b) => Number(needsAnswer(b)) - Number(needsAnswer(a)));
        }
        return [...groups.values()].sort((a, b) => Number(needsAnswer(b)) - Number(needsAnswer(a)));
    }
    if (typeof module === "object" && module.exports) module.exports = {groupTasks};
    else globalThis.groupTasks = groupTasks;
})();

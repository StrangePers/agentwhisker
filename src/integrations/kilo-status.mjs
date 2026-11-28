import bridge from "./agent-status.cjs";

const {writeStatus} = bridge;

export default {
    id: "agentwhisker-status",
    server: async () => {
        const sessions = new Map();
        const pendingWrites = new Map();
        const publish = (id, state, heartbeat = false) => {
            const writing = (pendingWrites.get(id) || Promise.resolve())
                .then(() => writeStatus("kilo-code", id, state, {heartbeat}))
                .catch(() => {});
            pendingWrites.set(id, writing);
            return writing.finally(() => {
                if (pendingWrites.get(id) === writing) pendingWrites.delete(id);
            });
        };
        const timer = setInterval(() => {
            for (const [id, session] of sessions) void publish(id, session.pending.size ? "waiting" : session.state, true);
        }, 60_000);
        timer.unref();
        return {event: async ({event}) => {
            const props = event.properties;
            const id = props?.sessionID || props?.info?.id;
            if (!id) return;
            const session = sessions.get(id) || {state: "idle", pending: new Set()};
            switch (event.type) {
                case "session.created": break;
                case "session.status":
                    if (props.status?.type === "waiting" && props.status.requestID) {
                        session.pending.add(props.status.requestID);
                    }
                    session.state = props.status?.type === "idle" ? "idle" : "running";
                    if (session.state === "idle") session.pending.clear();
                    break;
                case "session.idle":
                case "session.error":
                case "session.deleted":
                    session.state = event.type === "session.error" ? "failed" : "idle";
                    session.pending.clear();
                    break;
                case "permission.asked":
                case "question.asked": session.pending.add(props.id); break;
                case "permission.replied":
                case "question.replied":
                case "question.rejected": session.pending.delete(props.requestID); break;
                default: return;
            }
            if (event.type === "session.deleted") sessions.delete(id);
            else sessions.set(id, session);
            await publish(id, session.pending.size ? "waiting" : session.state);
        }};
    },
};

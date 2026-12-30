import { EventEmitter } from "node:events";

export interface GroupRealtimeEvent {
  type: "message" | "agreement" | "directory" | "photo" | "invite";
  groupId: string;
  timestamp: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __cercadetiBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!globalThis.__cercadetiBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(100);
    globalThis.__cercadetiBus = bus;
  }
  return globalThis.__cercadetiBus;
}

export function emitGroupEvent(groupId: string, type: GroupRealtimeEvent["type"]) {
  const evt: GroupRealtimeEvent = {
    type,
    groupId,
    timestamp: new Date().toISOString(),
  };
  getBus().emit(`group:${groupId}`, evt);
}

export function subscribeGroupEvents(
  groupId: string,
  handler: (event: GroupRealtimeEvent) => void
): () => void {
  const bus = getBus();
  const channel = `group:${groupId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}

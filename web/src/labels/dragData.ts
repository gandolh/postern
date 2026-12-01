import type { Id } from "@postern/jmap";

export const CONVERSATION_DRAG_TYPE = "application/x-postern-conversations";

export interface ConversationDrag {
  ids: Id[];
  all: boolean;
}

export function writeDrag(data: DataTransfer, drag: ConversationDrag): void {
  data.setData(CONVERSATION_DRAG_TYPE, JSON.stringify(drag));
  data.effectAllowed = "move";
}

export function isConversationDrag(data: Pick<DataTransfer, "types">): boolean {
  return Array.from(data.types).includes(CONVERSATION_DRAG_TYPE);
}

export function readDrag(data: Pick<DataTransfer, "getData">): ConversationDrag | null {
  try {
    const raw = JSON.parse(data.getData(CONVERSATION_DRAG_TYPE)) as Partial<ConversationDrag>;
    const ids = Array.isArray(raw.ids) ? raw.ids.filter((id): id is string => typeof id === "string") : [];
    return ids.length > 0 ? { ids, all: raw.all === true } : null;
  } catch {
    return null;
  }
}

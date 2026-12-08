import type { MilitaryEvent } from "../../entities/MilitaryEvent";

export type EventNode = {
  event: MilitaryEvent;
  status: "ongoing" | "upcoming" | "ended" | "unknown";
  children: EventNode[];
};

export interface MilitaryEventTreeProps {
  selectedYear: number;
  militaryEvents: MilitaryEvent[];
  setSelectedObject: (event: MilitaryEvent) => void;
}

function getEventStatus(event: MilitaryEvent, year: number): EventNode["status"] {
  if (event.start_date != null && year < event.start_date) return "upcoming";
  if (event.end_date != null && year > event.end_date) return "ended";
  return event.start_date == null && event.end_date == null ? "unknown" : "ongoing";
}

export function buildMilitaryEventTree(militaryEvents: MilitaryEvent[], selectedYear: number) {
  const byId = new Map<number, EventNode>();
  for (const event of militaryEvents) {
    byId.set(event.id, { event, status: getEventStatus(event, selectedYear), children: [] });
  }

  let root: EventNode | undefined;
  for (const node of byId.values()) {
    const parent = node.event.parent_id == null ? undefined : byId.get(node.event.parent_id);
    if (parent) parent.children.push(node);
    else root ??= node;
  }
  return root;
}

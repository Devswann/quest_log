import type { Quest } from "./quests";

export function shouldReplace(incoming: Pick<Quest, "updatedAt">, stored: Pick<Quest, "updatedAt">) {
  return Date.parse(incoming.updatedAt) >= Date.parse(stored.updatedAt);
}

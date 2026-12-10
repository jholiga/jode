import { AsyncResult, Atom } from "effect/reactivity";
import type { AsyncQuestion, EnvironmentId } from "@t3tools/contracts";

import { environmentSummaries } from "./presentation";
import { serverEnvironment } from "./server";

export interface ScopedAsyncQuestion {
  readonly environmentId: EnvironmentId;
  readonly question: AsyncQuestion;
}

export const allAsyncQuestionsAtom = Atom.make((get): ReadonlyArray<ScopedAsyncQuestion> => {
  const environmentIds = get(environmentSummaries.connectedEnvironmentIdsAtom);
  const items: Array<ScopedAsyncQuestion> = [];
  for (const environmentId of environmentIds) {
    const result = get(serverEnvironment.asyncQuestionsLive({ environmentId, input: {} }));
    const data = AsyncResult.getOrElse(result, () => null);
    if (!data) continue;
    for (const question of data.questions) {
      items.push({ environmentId, question });
    }
  }
  const priorityRank = (priority: AsyncQuestion["priority"]) =>
    priority === "high" ? 0 : priority === "normal" ? 1 : 2;
  items.sort((a, b) => {
    const aOpen = a.question.status === "open" ? 0 : 1;
    const bOpen = b.question.status === "open" ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    if (aOpen === 0) {
      const pDiff = priorityRank(a.question.priority) - priorityRank(b.question.priority);
      if (pDiff !== 0) return pDiff;
    }
    return Date.parse(b.question.createdAt) - Date.parse(a.question.createdAt);
  });
  return items;
});

import type { FocusTask } from "./session";

export const RESEARCH_CONTEXT = "整理科研上下文";

export function selectedFocusTask(tasks: FocusTask[], id?: string | null) {
  return tasks.find(t => t.id === id && t.kind !== "done" && t.kind !== "pending");
}

export function focusStartTask(tasks: FocusTask[], id: string | null | undefined, makeFree: () => FocusTask): FocusTask {
  return selectedFocusTask(tasks, id) ?? {
    ...makeFree(),
    title: RESEARCH_CONTEXT,
    projectType: "research",
  };
}

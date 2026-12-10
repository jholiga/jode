import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { AsyncQuestion, EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CornerDownLeftIcon,
  InboxIcon,
  MessageCircleQuestionIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";

import { getLocalStorageItem, setLocalStorageItem } from "~/hooks/useLocalStorage";
import { cn, isMacPlatform } from "~/lib/utils";
import { allAsyncQuestionsAtom, type ScopedAsyncQuestion } from "~/state/asyncQuestions";
import { useThreadShells } from "~/state/entities";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";
import { buildThreadRouteParams } from "~/threadRoutes";

import ChatMarkdown from "../ChatMarkdown";
import { Button } from "../ui/button";
import { CheckboxMark } from "../ui/checkbox";
import { Kbd } from "../ui/kbd";
import { ScrollArea } from "../ui/scroll-area";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { toastManager } from "../ui/toast";

const DRAWER_WIDTH_STORAGE_KEY = "jode_questions_drawer_width";
const DEFAULT_DRAWER_WIDTH = 368;
const MIN_DRAWER_WIDTH = 300;
const MAX_DRAWER_WIDTH = 560;

function readInitialDrawerWidth(): number {
  const stored = getLocalStorageItem(DRAWER_WIDTH_STORAGE_KEY, Schema.String);
  if (!stored) return DEFAULT_DRAWER_WIDTH;
  const parsed = Number.parseInt(stored, 10);
  if (Number.isNaN(parsed)) return DEFAULT_DRAWER_WIDTH;
  return Math.max(MIN_DRAWER_WIDTH, Math.min(MAX_DRAWER_WIDTH, parsed));
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

function OptionRadioDot({ checked }: { readonly checked: boolean }) {
  return (
    <span
      className={cn(
        "flex size-3.5 shrink-0 items-center justify-center rounded-full border transition-colors",
        checked ? "border-foreground bg-foreground" : "border-muted-foreground/40",
      )}
    >
      {checked ? <span className="size-1.5 rounded-full bg-background" /> : null}
    </span>
  );
}

interface AsyncQuestionCardProps {
  readonly item: ScopedAsyncQuestion;
  readonly busy: boolean;
  readonly onAnswer: (
    item: ScopedAsyncQuestion,
    selectedOptions: ReadonlyArray<string>,
    answerText: string,
  ) => Promise<void>;
  readonly onDismiss: (item: ScopedAsyncQuestion) => Promise<void>;
  readonly onOpenThread: (environmentId: EnvironmentId, threadId: ThreadId) => void;
}

function AsyncQuestionCard({
  item,
  busy,
  onAnswer,
  onDismiss,
  onOpenThread,
}: AsyncQuestionCardProps) {
  const gt = useGT();
  const { environmentId, question } = item;
  const [selectedOptions, setSelectedOptions] = useState<ReadonlyArray<string>>([]);
  const [answerText, setAnswerText] = useState("");
  const threadRef = scopeThreadRef(environmentId, question.threadId);

  const toggleOption = (optionValue: string) => {
    if (busy) return;
    if (question.multiSelect) {
      setSelectedOptions((prev) =>
        prev.includes(optionValue)
          ? prev.filter((value) => value !== optionValue)
          : [...prev, optionValue],
      );
      return;
    }
    setSelectedOptions((prev) => (prev[0] === optionValue ? [] : [optionValue]));
  };

  const canSubmit = !busy && (selectedOptions.length > 0 || answerText.trim().length > 0);

  const submit = () => {
    if (!canSubmit) return;
    void onAnswer(item, selectedOptions, answerText);
  };

  const handleTextareaKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div
      className={cn(
        "group/card rounded-lg border bg-card/80 p-3 transition-colors duration-150",
        question.priority === "high" ? "border-warning/45" : "border-border/80",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <SharedTooltipTrigger
            label={gt`Non-blocking: agent continues working while you answer`}
            render={
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/12 px-1.5 py-0.5 text-3xs font-medium text-success-foreground">
                <span className="size-1.5 rounded-full bg-success" />
                <T>Working</T>
              </span>
            }
          />
          {question.priority === "high" ? (
            <span className="shrink-0 rounded-full bg-warning/15 px-1.5 py-0.5 text-3xs font-medium text-warning-foreground">
              <T>High</T>
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => onOpenThread(environmentId, question.threadId)}
            className="flex min-w-0 items-center gap-0.5 truncate text-2xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span className="truncate">{question.threadTitle ?? gt`Thread`}</span>
            <ArrowUpRightIcon className="size-3 shrink-0 opacity-60" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span className="text-3xs text-muted-foreground/70">
            {formatRelativeTime(question.createdAt)}
          </span>
          <SharedTooltipTrigger
            label={gt`Dismiss without answering`}
            render={
              <button
                type="button"
                disabled={busy}
                onClick={() => void onDismiss(item)}
                aria-label={gt`Dismiss question`}
                className="rounded p-0.5 text-muted-foreground/60 opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover/card:opacity-100 focus-visible:opacity-100 disabled:opacity-30"
              >
                <XIcon className="size-3.5" />
              </button>
            }
          />
        </div>
      </div>

      <div className="mb-1 text-xs font-medium text-foreground">{question.header}</div>

      <div className="text-xs leading-relaxed text-foreground/85">
        <ChatMarkdown text={question.question} cwd={undefined} threadRef={threadRef} lineBreaks />
      </div>

      {question.context ? (
        <div className="mt-2 rounded-md border border-border/60 bg-muted/35 px-2.5 py-1.5 text-2xs leading-relaxed text-muted-foreground">
          {question.context}
        </div>
      ) : null}

      {question.options.length > 0 ? (
        <div className="mt-2.5 flex flex-col gap-1">
          {question.options.map((option) => {
            const optionValue = option.value ?? option.label;
            const isSelected = selectedOptions.includes(optionValue);
            return (
              <button
                key={`${optionValue}:${option.label}`}
                type="button"
                disabled={busy}
                onClick={() => toggleOption(optionValue)}
                className={cn(
                  "flex w-full items-start gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors duration-100",
                  isSelected
                    ? "border-foreground/30 bg-muted/70 text-foreground"
                    : "border-transparent bg-muted/25 text-foreground/80 hover:bg-muted/50",
                  busy && "cursor-not-allowed opacity-50",
                )}
              >
                <span className="mt-0.5 flex shrink-0 items-center">
                  {question.multiSelect ? (
                    <CheckboxMark checked={isSelected} variant="contrast" />
                  ) : (
                    <OptionRadioDot checked={isSelected} />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium leading-snug">{option.label}</span>
                  {option.description ? (
                    <span className="mt-0.5 block text-2xs leading-snug text-muted-foreground">
                      {option.description}
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {question.allowCustomAnswer ? (
        <div className="mt-2.5 flex items-end gap-1.5">
          <textarea
            rows={1}
            disabled={busy}
            value={answerText}
            onChange={(event) => setAnswerText(event.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder={
              question.options.length > 0
                ? gt`Add a note or custom answer...`
                : gt`Type your answer...`
            }
            className="max-h-28 min-h-8 flex-1 resize-y rounded-md border border-input bg-background/80 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:outline-none disabled:opacity-50"
          />
          <Button size="xs" disabled={!canSubmit} onClick={submit} aria-label={gt`Send answer`}>
            <CornerDownLeftIcon className="size-3" />
            <T>Send</T>
          </Button>
        </div>
      ) : (
        <div className="mt-2.5 flex justify-end">
          <Button size="xs" disabled={!canSubmit} onClick={submit}>
            <CornerDownLeftIcon className="size-3" />
            <T>Send</T>
          </Button>
        </div>
      )}
    </div>
  );
}

function BlockingThreadCard({
  thread,
  onOpenThread,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly onOpenThread: (environmentId: EnvironmentId, threadId: ThreadId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpenThread(thread.environmentId, thread.id)}
      className="flex w-full items-center justify-between gap-2 rounded-lg border border-warning/45 bg-warning-surface px-3 py-2.5 text-left transition-colors hover:bg-warning/15"
    >
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning/20 px-1.5 py-0.5 text-3xs font-medium text-warning-foreground">
            <span className="size-1.5 rounded-full bg-warning" />
            <T>Waiting</T>
          </span>
          <span className="truncate text-xs font-medium text-foreground">{thread.title}</span>
        </div>
        <div className="text-2xs text-muted-foreground">
          <T>Agent paused for input. Click to jump to thread.</T>
        </div>
      </div>
      <ArrowUpRightIcon className="size-4 shrink-0 text-warning-foreground" />
    </button>
  );
}

function DeliveryStatus({ delivery }: { readonly delivery: AsyncQuestion["delivery"] }) {
  switch (delivery) {
    case "steered":
      return <T>Steered into turn</T>;
    case "queued":
      return <T>Queued for agent</T>;
    case "started":
    case "restarted":
      return <T>Sent to thread</T>;
    default:
      return null;
  }
}

function HistoryQuestionCard({
  item,
  onOpenThread,
}: {
  readonly item: ScopedAsyncQuestion;
  readonly onOpenThread: (environmentId: EnvironmentId, threadId: ThreadId) => void;
}) {
  const gt = useGT();
  const { environmentId, question } = item;

  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenThread(environmentId, question.threadId)}
          className="flex min-w-0 items-center gap-1 truncate text-2xs text-muted-foreground hover:text-foreground"
        >
          <span className="truncate">{question.threadTitle ?? gt`Thread`}</span>
          <ArrowUpRightIcon className="size-3 shrink-0 opacity-60" />
        </button>
        <span className="shrink-0 text-3xs text-muted-foreground/70">
          {formatRelativeTime(question.answeredAt ?? question.createdAt)}
        </span>
      </div>
      <div className="text-xs font-medium text-foreground/90">{question.header}</div>
      <div className="mt-0.5 line-clamp-2 text-2xs text-muted-foreground">{question.question}</div>
      {question.status === "dismissed" ? (
        <div className="mt-2 text-2xs italic text-muted-foreground/70">
          <T>Dismissed</T>
        </div>
      ) : (
        <div className="mt-2 rounded-md bg-muted/45 px-2 py-1.5 text-2xs text-foreground/85">
          {question.selectedOptions && question.selectedOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {question.selectedOptions.map((choice) => (
                <span
                  key={choice}
                  className="inline-flex items-center gap-1 rounded bg-background/80 px-1.5 py-0.5 font-medium"
                >
                  <CheckIcon className="size-2.5 text-success" />
                  {choice}
                </span>
              ))}
            </div>
          ) : null}
          {question.answerText ? (
            <div className={cn(question.selectedOptions?.length ? "mt-1" : undefined)}>
              {question.answerText}
            </div>
          ) : null}
          {question.delivery && question.delivery !== "none" ? (
            <div className="mt-1 text-3xs text-muted-foreground/75">
              <DeliveryStatus delivery={question.delivery} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function QuestionsDrawerHost() {
  const gt = useGT();
  const navigate = useNavigate();
  const asyncQuestions = useAtomValue(allAsyncQuestionsAtom);
  const threadShells = useThreadShells();
  const answerCommand = useAtomCommand(serverEnvironment.answerAsyncQuestion, {
    label: "answer async question",
  });
  const dismissCommand = useAtomCommand(serverEnvironment.dismissAsyncQuestion, {
    label: "dismiss async question",
  });

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"open" | "history">("open");
  const [width, setWidth] = useState(readInitialDrawerWidth);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());
  const seenOpenIdsRef = useRef<Set<string> | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  const openAsyncQuestions = asyncQuestions.filter((item) => item.question.status === "open");
  const historyQuestions = asyncQuestions.filter((item) => item.question.status !== "open");
  const blockingThreads = threadShells.filter(
    (thread) => thread.archivedAt === null && thread.hasPendingUserInput,
  );
  const totalOpenCount = openAsyncQuestions.length + blockingThreads.length;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- global Cmd/Ctrl+Shift+Q shortcut to toggle the persistent Questions drawer
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = isMacPlatform(navigator.platform) ? event.metaKey : event.ctrlKey;
      if (mod && event.shiftKey && event.key.toLowerCase() === "q") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (
        event.key === "Escape" &&
        open &&
        drawerRef.current?.contains(document.activeElement)
      ) {
        event.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- surfaces a toast when a brand-new async question arrives while the drawer is closed
  useEffect(() => {
    const currentIds = new Set(openAsyncQuestions.map((item) => item.question.id));
    if (seenOpenIdsRef.current === null) {
      seenOpenIdsRef.current = currentIds;
      return;
    }
    const newlyArrived = openAsyncQuestions.filter(
      (item) => !seenOpenIdsRef.current?.has(item.question.id),
    );
    seenOpenIdsRef.current = currentIds;
    if (newlyArrived.length === 0 || open) return;
    const latest = newlyArrived[0];
    if (!latest) return;
    const sourceTitle = latest.question.threadTitle ?? gt`Agent`;
    toastManager.add({
      type: "info",
      title: gt`Question from ${{ sourceTitle }}`,
      description: latest.question.header,
      actionProps: {
        children: gt`Answer`,
        onClick: () => {
          setActiveTab("open");
          setOpen(true);
        },
      },
    });
  }, [gt, openAsyncQuestions, open]);

  const handleOpenThread = (environmentId: EnvironmentId, threadId: ThreadId) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(environmentId, threadId)),
    });
  };

  const handleAnswer = async (
    item: ScopedAsyncQuestion,
    selectedOptions: ReadonlyArray<string>,
    answerText: string,
  ) => {
    const id = item.question.id;
    setBusyIds((prev) => new Set(prev).add(id));
    const result = await answerCommand({
      environmentId: item.environmentId,
      input: {
        id,
        ...(selectedOptions.length > 0 ? { selectedOptions } : {}),
        ...(answerText.trim().length > 0 ? { answerText: answerText.trim() } : {}),
      },
    });
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (result._tag === "Success") {
      const delivery = result.value.question.delivery;
      const title =
        delivery === "steered"
          ? gt`Steered into turn`
          : delivery === "queued"
            ? gt`Queued for agent`
            : gt`Answer sent`;
      toastManager.add({
        type: "success",
        title,
        description: item.question.header,
      });
    } else {
      toastManager.add({
        type: "error",
        title: gt`Could not send answer`,
      });
    }
  };

  const handleDismiss = async (item: ScopedAsyncQuestion) => {
    const id = item.question.id;
    setBusyIds((prev) => new Set(prev).add(id));
    await dismissCommand({
      environmentId: item.environmentId,
      input: { id },
    });
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const startResize = (startX: number) => {
    const initialWidth = width;
    const onMove = (event: PointerEvent) => {
      const next = Math.max(
        MIN_DRAWER_WIDTH,
        Math.min(MAX_DRAWER_WIDTH, initialWidth + (startX - event.clientX)),
      );
      setWidth(next);
    };
    const onUp = (event: PointerEvent) => {
      const finalWidth = Math.max(
        MIN_DRAWER_WIDTH,
        Math.min(MAX_DRAWER_WIDTH, initialWidth + (startX - event.clientX)),
      );
      setLocalStorageItem(DRAWER_WIDTH_STORAGE_KEY, String(finalWidth), Schema.String);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const shortcutHint = isMacPlatform(navigator.platform) ? "⌘⇧Q" : "Ctrl+Shift+Q";

  return (
    <>
      {!open ? (
        <div className="fixed right-3 top-2.5 z-40 flex items-center">
          {totalOpenCount > 0 ? (
            <SharedTooltipTrigger
              label={gt`Questions (${{ shortcutHint }})`}
              side="bottom"
              render={
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("open");
                    setOpen(true);
                  }}
                  aria-label={gt`Open Questions panel`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-warning px-2.5 text-xs font-semibold text-primary-foreground shadow-sm ring-2 ring-inset ring-warning/50 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <MessageCircleQuestionIcon className="size-3.5 shrink-0" />
                  <span>
                    {totalOpenCount === 1 ? (
                      <T>1 Question</T>
                    ) : (
                      gt`${{ count: totalOpenCount }} Questions`
                    )}
                  </span>
                </button>
              }
            />
          ) : (
            <SharedTooltipTrigger
              label={gt`Questions (${{ shortcutHint }})`}
              side="bottom"
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setOpen(true)}
                  aria-label={gt`Open Questions panel`}
                >
                  <MessageCircleQuestionIcon className="size-4 text-muted-foreground" />
                </Button>
              }
            />
          )}
        </div>
      ) : null}

      <aside
        ref={drawerRef}
        aria-label={gt`Questions panel`}
        aria-hidden={!open}
        style={open ? { width: `${width}px` } : { width: "0px" }}
        className={cn(
          "relative flex h-dvh shrink-0 flex-col overflow-hidden bg-background transition-[width,opacity] duration-200 ease-out",
          open ? "border-l border-border opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        {open ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={gt`Resize Questions panel`}
              onPointerDown={(event) => {
                event.preventDefault();
                startResize(event.clientX);
              }}
              className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize transition-colors hover:bg-ring/30"
            />

            <header className="flex h-[var(--workspace-topbar-height,40px)] shrink-0 items-center justify-between gap-2 border-b border-border/80 px-3">
              <div className="flex items-center gap-2">
                <MessageCircleQuestionIcon className="size-4 text-muted-foreground" />
                <span className="text-xs font-semibold text-foreground">
                  <T>Questions</T>
                </span>
                {totalOpenCount > 0 ? (
                  <span className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-warning px-1.5 text-3xs font-semibold text-primary-foreground">
                    {totalOpenCount}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                <div className="flex items-center rounded-md bg-muted/60 p-0.5 text-2xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab("open")}
                    className={cn(
                      "rounded px-2 py-0.5 font-medium transition-colors",
                      activeTab === "open"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <T>Open</T>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("history")}
                    className={cn(
                      "rounded px-2 py-0.5 font-medium transition-colors",
                      activeTab === "history"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <T>History</T>
                  </button>
                </div>

                <div className="hidden sm:inline-flex">
                  <Kbd>{shortcutHint}</Kbd>
                </div>

                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setOpen(false)}
                  aria-label={gt`Close Questions panel`}
                >
                  <XIcon className="size-3.5" />
                </Button>
              </div>
            </header>

            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-2.5 p-3">
                {activeTab === "open" ? (
                  totalOpenCount === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                      <InboxIcon className="size-6 text-muted-foreground/40" />
                      <div className="text-xs font-medium text-foreground/80">
                        <T>No open questions</T>
                      </div>
                      <p className="max-w-60 text-2xs leading-relaxed text-muted-foreground">
                        <T>
                          When an agent asks a question, it appears here so you can answer whenever
                          convenient while work continues.
                        </T>
                      </p>
                    </div>
                  ) : (
                    <>
                      {blockingThreads.map((thread) => (
                        <BlockingThreadCard
                          key={`${thread.environmentId}:${thread.id}`}
                          thread={thread}
                          onOpenThread={handleOpenThread}
                        />
                      ))}
                      {openAsyncQuestions.map((item) => (
                        <AsyncQuestionCard
                          key={`${item.environmentId}:${item.question.id}`}
                          item={item}
                          busy={busyIds.has(item.question.id)}
                          onAnswer={handleAnswer}
                          onDismiss={handleDismiss}
                          onOpenThread={handleOpenThread}
                        />
                      ))}
                    </>
                  )
                ) : historyQuestions.length === 0 ? (
                  <div className="py-12 text-center text-xs text-muted-foreground">
                    <T>No answered questions yet.</T>
                  </div>
                ) : (
                  historyQuestions.map((item) => (
                    <HistoryQuestionCard
                      key={`${item.environmentId}:${item.question.id}`}
                      item={item}
                      onOpenThread={handleOpenThread}
                    />
                  ))
                )}
              </div>
            </ScrollArea>
          </>
        ) : null}
      </aside>
    </>
  );
}

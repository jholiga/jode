import {
  type AsyncQuestion,
  AsyncQuestionAnswerInput,
  type AsyncQuestionDelivery,
  AsyncQuestionDismissInput,
  AsyncQuestionError,
  AsyncQuestionId,
  AsyncQuestionListResult,
  AsyncQuestionMutationResult,
  AsyncQuestionOption,
  type AsyncQuestionPriority,
  type AsyncQuestionStatus,
  CommandId,
  IsoDateTime,
  MessageId,
  ProjectId,
  ThreadId,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";
import * as Stream from "effect/Stream";

import * as ThreadManagementService from "../orchestration-v2/ThreadManagementService.ts";

interface AsyncQuestionRow {
  readonly id: string;
  readonly thread_id: string;
  readonly thread_title: string | null;
  readonly project_id: string | null;
  readonly header: string;
  readonly question: string;
  readonly context: string | null;
  readonly options_json: string;
  readonly multi_select: number;
  readonly allow_custom_answer: number;
  readonly priority: string;
  readonly status: string;
  readonly selected_options_json: string | null;
  readonly answer_text: string | null;
  readonly delivery: string | null;
  readonly created_at: string;
  readonly answered_at: string | null;
}

export interface AskAsyncQuestionInput {
  readonly threadId: ThreadId;
  readonly header: string;
  readonly question: string;
  readonly context?: string | undefined;
  readonly options?: ReadonlyArray<AsyncQuestionOption> | undefined;
  readonly multiSelect?: boolean | undefined;
  readonly allowCustomAnswer?: boolean | undefined;
  readonly priority?: AsyncQuestionPriority | undefined;
}

export interface AsyncQuestionServiceShape {
  readonly ask: (input: AskAsyncQuestionInput) => Effect.Effect<AsyncQuestion, AsyncQuestionError>;
  readonly list: () => Effect.Effect<AsyncQuestionListResult, AsyncQuestionError>;
  readonly listForThread: (
    threadId: ThreadId,
  ) => Effect.Effect<ReadonlyArray<AsyncQuestion>, AsyncQuestionError>;
  readonly answer: (
    input: AsyncQuestionAnswerInput,
  ) => Effect.Effect<AsyncQuestionMutationResult, AsyncQuestionError>;
  readonly dismiss: (
    input: AsyncQuestionDismissInput,
  ) => Effect.Effect<AsyncQuestionMutationResult, AsyncQuestionError>;
  readonly subscribeList: () => Stream.Stream<AsyncQuestionListResult, AsyncQuestionError>;
}

export class AsyncQuestionService extends Context.Service<
  AsyncQuestionService,
  AsyncQuestionServiceShape
>()("t3/asyncQuestions/AsyncQuestionService") {}

const OptionsJson = Schema.fromJsonString(Schema.Array(AsyncQuestionOption));
const StringArrayJson = Schema.fromJsonString(Schema.Array(Schema.String));

const decodeOptionsSync = Schema.decodeSync(OptionsJson);
const encodeOptionsEffect = Schema.encodeEffect(OptionsJson);
const decodeStringArraySync = Schema.decodeSync(StringArrayJson);
const encodeStringArrayEffect = Schema.encodeEffect(StringArrayJson);
const decodeAsyncQuestionIdSync = Schema.decodeSync(AsyncQuestionId);
const decodeThreadIdSync = Schema.decodeSync(ThreadId);
const decodeProjectIdSync = Schema.decodeSync(ProjectId);
const decodeIsoDateTimeSync = Schema.decodeSync(IsoDateTime);

const decodeOptionsJson = (raw: string): ReadonlyArray<AsyncQuestionOption> => {
  try {
    return decodeOptionsSync(raw);
  } catch {
    return [];
  }
};

const decodeStringArrayJson = (raw: string): ReadonlyArray<string> => {
  try {
    return decodeStringArraySync(raw);
  } catch {
    return [];
  }
};

const questionError = (
  message: string,
  extra?: { readonly questionId?: AsyncQuestionId; readonly cause?: unknown },
) =>
  new AsyncQuestionError({
    message,
    ...(extra?.questionId !== undefined ? { questionId: extra.questionId } : {}),
    ...(extra?.cause !== undefined ? { cause: extra.cause } : {}),
  });

const toPriority = (value: string): AsyncQuestionPriority =>
  value === "high" || value === "low" ? value : "normal";

const toStatus = (value: string): AsyncQuestionStatus =>
  value === "answered" || value === "dismissed" ? value : "open";

const toDelivery = (value: string | null): AsyncQuestionDelivery | undefined =>
  value === "started" ||
  value === "queued" ||
  value === "steered" ||
  value === "restarted" ||
  value === "none"
    ? value
    : undefined;

const rowToAsyncQuestion = (row: AsyncQuestionRow): AsyncQuestion => {
  const selected = row.selected_options_json
    ? decodeStringArrayJson(row.selected_options_json)
    : undefined;
  const delivery = toDelivery(row.delivery);
  return {
    id: decodeAsyncQuestionIdSync(row.id),
    threadId: decodeThreadIdSync(row.thread_id),
    threadTitle: row.thread_title,
    projectId: row.project_id ? decodeProjectIdSync(row.project_id) : null,
    header: row.header,
    question: row.question,
    ...(row.context ? { context: row.context } : {}),
    options: decodeOptionsJson(row.options_json),
    multiSelect: row.multi_select === 1,
    allowCustomAnswer: row.allow_custom_answer !== 0,
    priority: toPriority(row.priority),
    status: toStatus(row.status),
    ...(selected !== undefined ? { selectedOptions: selected } : {}),
    ...(row.answer_text !== null ? { answerText: row.answer_text } : {}),
    ...(delivery !== undefined ? { delivery } : {}),
    createdAt: decodeIsoDateTimeSync(row.created_at),
    ...(row.answered_at ? { answeredAt: decodeIsoDateTimeSync(row.answered_at) } : {}),
  };
};

const formatAnswerMessage = (
  question: AsyncQuestion,
  selectedOptions: ReadonlyArray<string>,
  answerText: string | undefined,
): string => {
  const lines: Array<string> = [
    `[Questions Panel Answer: ${question.header}]`,
    `Question: ${question.question}`,
  ];
  if (selectedOptions.length > 0) {
    lines.push(`Selected: ${selectedOptions.join(", ")}`);
  }
  const trimmed = answerText?.trim();
  if (trimmed) {
    lines.push(`Answer: ${trimmed}`);
  }
  return lines.join("\n");
};

export const layer: Layer.Layer<
  AsyncQuestionService,
  never,
  SqlClient.SqlClient | ThreadManagementService.ThreadManagementService | SecureRandom.SecureRandom
> = Layer.effect(
  AsyncQuestionService,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const threadManagement = yield* ThreadManagementService.ThreadManagementService;
    const random = yield* SecureRandom.SecureRandom;
    const changesPubSub = yield* PubSub.sliding<void>(1);

    const notifyChange = PubSub.publish(changesPubSub, undefined).pipe(Effect.asVoid);

    const getRow = (id: AsyncQuestionId) =>
      sql<AsyncQuestionRow>`SELECT * FROM async_questions WHERE id = ${id} LIMIT 1`.pipe(
        Effect.map((rows) => rows[0] ?? null),
        Effect.mapError((cause) =>
          questionError("Could not read async question.", { questionId: id, cause }),
        ),
      );

    const list: AsyncQuestionServiceShape["list"] = Effect.fn("AsyncQuestionService.list")(
      function* () {
        const rows = yield* sql<AsyncQuestionRow>`
          SELECT * FROM async_questions
          ORDER BY
            CASE status WHEN 'open' THEN 0 ELSE 1 END ASC,
            CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END ASC,
            created_at DESC
          LIMIT 200
        `.pipe(
          Effect.mapError((cause) => questionError("Could not list async questions.", { cause })),
        );
        return { questions: rows.map(rowToAsyncQuestion) };
      },
    );

    const listForThread: AsyncQuestionServiceShape["listForThread"] = Effect.fn(
      "AsyncQuestionService.listForThread",
    )(function* (threadId: ThreadId) {
      const rows = yield* sql<AsyncQuestionRow>`
        SELECT * FROM async_questions
        WHERE thread_id = ${threadId}
        ORDER BY created_at DESC
        LIMIT 50
      `.pipe(
        Effect.mapError((cause) =>
          questionError("Could not list async questions for thread.", { cause }),
        ),
      );
      return rows.map(rowToAsyncQuestion);
    });

    const ask: AsyncQuestionServiceShape["ask"] = Effect.fn("AsyncQuestionService.ask")(function* (
      input: AskAsyncQuestionInput,
    ) {
      const id = AsyncQuestionId.make(`aq_${yield* random.uuidV4()}`);
      const now = DateTime.formatIso(yield* DateTime.now);
      const shell = yield* threadManagement
        .getThreadShell(input.threadId)
        .pipe(Effect.orElseSucceed(() => null));
      const threadTitle = shell?.title ?? null;
      const projectId = shell?.projectId ?? null;
      const options = input.options ?? [];
      const optionsJson = yield* encodeOptionsEffect(options).pipe(
        Effect.mapError((cause) =>
          questionError("Could not encode question options.", { questionId: id, cause }),
        ),
      );
      const multiSelect = input.multiSelect === true;
      const allowCustomAnswer = input.allowCustomAnswer !== false;
      const priority = input.priority ?? "normal";

      yield* sql`
          INSERT INTO async_questions (
            id, thread_id, thread_title, project_id, header, question, context,
            options_json, multi_select, allow_custom_answer, priority, status, created_at
          ) VALUES (
            ${id},
            ${input.threadId},
            ${threadTitle},
            ${projectId},
            ${input.header},
            ${input.question},
            ${input.context ?? null},
            ${optionsJson},
            ${multiSelect ? 1 : 0},
            ${allowCustomAnswer ? 1 : 0},
            ${priority},
            'open',
            ${now}
          )
        `.pipe(
        Effect.mapError((cause) =>
          questionError("Could not save async question.", { questionId: id, cause }),
        ),
      );

      yield* notifyChange;
      const row = yield* getRow(id);
      if (row === null) {
        return yield* questionError("Saved async question could not be reloaded.", {
          questionId: id,
        });
      }
      return rowToAsyncQuestion(row);
    });

    const answer: AsyncQuestionServiceShape["answer"] = Effect.fn("AsyncQuestionService.answer")(
      function* (input: AsyncQuestionAnswerInput) {
        const existingRow = yield* getRow(input.id);
        if (existingRow === null) {
          return yield* questionError("Question not found.", { questionId: input.id });
        }
        const existing = rowToAsyncQuestion(existingRow);
        if (existing.status !== "open") {
          return { question: existing };
        }

        const selectedOptions = input.selectedOptions ?? [];
        const answerText = input.answerText?.trim() || undefined;
        if (selectedOptions.length === 0 && !answerText) {
          return yield* questionError("Provide an answer or select at least one option.", {
            questionId: input.id,
          });
        }

        const selectedJson = yield* encodeStringArrayEffect(selectedOptions).pipe(
          Effect.mapError((cause) =>
            questionError("Could not encode selected options.", { questionId: input.id, cause }),
          ),
        );

        let delivery: AsyncQuestionDelivery = "none";
        const shell = yield* threadManagement
          .getThreadShell(existing.threadId)
          .pipe(Effect.orElseSucceed(() => null));

        if (shell !== null && shell.deletedAt === null) {
          const text = formatAnswerMessage(existing, selectedOptions, answerText);
          const commandId = CommandId.make(`cmd_${yield* random.uuidV4()}`);
          const messageId = MessageId.make(`msg_${yield* random.uuidV4()}`);
          const sent = yield* threadManagement
            .sendToThread({
              projectId: shell.projectId,
              commandId,
              threadId: existing.threadId,
              messageId,
              text,
              attachments: [],
              mode: "auto",
              createdBy: "user",
              creationSource: "web",
            })
            .pipe(Effect.orElseSucceed(() => null));
          if (sent !== null) {
            delivery = sent.delivery;
          }
        }

        const now = DateTime.formatIso(yield* DateTime.now);
        yield* sql`
          UPDATE async_questions
          SET
            status = 'answered',
            selected_options_json = ${selectedJson},
            answer_text = ${answerText ?? null},
            delivery = ${delivery},
            answered_at = ${now}
          WHERE id = ${input.id}
        `.pipe(
          Effect.mapError((cause) =>
            questionError("Could not update answered question.", {
              questionId: input.id,
              cause,
            }),
          ),
        );

        yield* notifyChange;
        const updatedRow = yield* getRow(input.id);
        if (updatedRow === null) {
          return yield* questionError("Updated question could not be reloaded.", {
            questionId: input.id,
          });
        }
        return { question: rowToAsyncQuestion(updatedRow) };
      },
    );

    const dismiss: AsyncQuestionServiceShape["dismiss"] = Effect.fn("AsyncQuestionService.dismiss")(
      function* (input: AsyncQuestionDismissInput) {
        const existingRow = yield* getRow(input.id);
        if (existingRow === null) {
          return yield* questionError("Question not found.", { questionId: input.id });
        }
        const now = DateTime.formatIso(yield* DateTime.now);
        yield* sql`
          UPDATE async_questions
          SET status = 'dismissed', answered_at = ${now}
          WHERE id = ${input.id}
        `.pipe(
          Effect.mapError((cause) =>
            questionError("Could not dismiss question.", { questionId: input.id, cause }),
          ),
        );

        yield* notifyChange;
        const updatedRow = yield* getRow(input.id);
        if (updatedRow === null) {
          return yield* questionError("Dismissed question could not be reloaded.", {
            questionId: input.id,
          });
        }
        return { question: rowToAsyncQuestion(updatedRow) };
      },
    );

    const subscribeList: AsyncQuestionServiceShape["subscribeList"] = () =>
      Stream.unwrap(
        Effect.gen(function* () {
          const subscription = yield* PubSub.subscribe(changesPubSub);
          return Stream.concat(
            Stream.fromEffect(list()),
            Stream.fromSubscription(subscription).pipe(Stream.mapEffect(() => list())),
          );
        }),
      );

    return AsyncQuestionService.of({
      ask,
      list,
      listForThread,
      answer,
      dismiss,
      subscribeList,
    });
  }),
);

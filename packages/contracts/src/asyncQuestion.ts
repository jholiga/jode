import * as Schema from "effect/Schema";

import { IsoDateTime, ProjectId, ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";

export const AsyncQuestionId = TrimmedNonEmptyString.pipe(Schema.brand("AsyncQuestionId"));
export type AsyncQuestionId = typeof AsyncQuestionId.Type;

export const AsyncQuestionStatus = Schema.Literals(["open", "answered", "dismissed"]);
export type AsyncQuestionStatus = typeof AsyncQuestionStatus.Type;

export const AsyncQuestionPriority = Schema.Literals(["low", "normal", "high"]);
export type AsyncQuestionPriority = typeof AsyncQuestionPriority.Type;

export const AsyncQuestionOption = Schema.Struct({
  label: TrimmedNonEmptyString,
  description: Schema.optional(Schema.String),
  value: Schema.optional(Schema.String),
});
export type AsyncQuestionOption = typeof AsyncQuestionOption.Type;

export const AsyncQuestionDelivery = Schema.Literals([
  "started",
  "queued",
  "steered",
  "restarted",
  "none",
]);
export type AsyncQuestionDelivery = typeof AsyncQuestionDelivery.Type;

export const AsyncQuestion = Schema.Struct({
  id: AsyncQuestionId,
  threadId: ThreadId,
  threadTitle: Schema.NullOr(Schema.String),
  projectId: Schema.NullOr(ProjectId),
  header: Schema.String,
  question: Schema.String,
  context: Schema.optional(Schema.String),
  options: Schema.Array(AsyncQuestionOption),
  multiSelect: Schema.Boolean,
  allowCustomAnswer: Schema.Boolean,
  priority: AsyncQuestionPriority,
  status: AsyncQuestionStatus,
  selectedOptions: Schema.optional(Schema.Array(Schema.String)),
  answerText: Schema.optional(Schema.String),
  delivery: Schema.optional(AsyncQuestionDelivery),
  createdAt: IsoDateTime,
  answeredAt: Schema.optional(IsoDateTime),
});
export type AsyncQuestion = typeof AsyncQuestion.Type;

export const AsyncQuestionListInput = Schema.Struct({});
export type AsyncQuestionListInput = typeof AsyncQuestionListInput.Type;

export const AsyncQuestionListResult = Schema.Struct({
  questions: Schema.Array(AsyncQuestion),
});
export type AsyncQuestionListResult = typeof AsyncQuestionListResult.Type;

export const AsyncQuestionAnswerInput = Schema.Struct({
  id: AsyncQuestionId,
  selectedOptions: Schema.optional(Schema.Array(Schema.String)),
  answerText: Schema.optional(Schema.String),
});
export type AsyncQuestionAnswerInput = typeof AsyncQuestionAnswerInput.Type;

export const AsyncQuestionDismissInput = Schema.Struct({
  id: AsyncQuestionId,
});
export type AsyncQuestionDismissInput = typeof AsyncQuestionDismissInput.Type;

export const AsyncQuestionMutationResult = Schema.Struct({
  question: AsyncQuestion,
});
export type AsyncQuestionMutationResult = typeof AsyncQuestionMutationResult.Type;

export class AsyncQuestionError extends Schema.TaggedError<AsyncQuestionError>()(
  "AsyncQuestionError",
  {
    message: Schema.String,
    questionId: Schema.optional(AsyncQuestionId),
    cause: Schema.optional(Schema.Defect()),
  },
) {}

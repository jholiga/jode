import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`CREATE TABLE async_questions (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL,
    thread_title TEXT,
    project_id TEXT,
    header TEXT NOT NULL,
    question TEXT NOT NULL,
    context TEXT,
    options_json TEXT NOT NULL,
    multi_select INTEGER NOT NULL DEFAULT 0,
    allow_custom_answer INTEGER NOT NULL DEFAULT 1,
    priority TEXT NOT NULL DEFAULT 'normal',
    status TEXT NOT NULL DEFAULT 'open',
    selected_options_json TEXT,
    answer_text TEXT,
    delivery TEXT,
    created_at TEXT NOT NULL,
    answered_at TEXT
  )`;
  yield* sql`CREATE INDEX async_questions_status_created_idx ON async_questions(status, created_at DESC)`;
  yield* sql`CREATE INDEX async_questions_thread_idx ON async_questions(thread_id, created_at DESC)`;
});

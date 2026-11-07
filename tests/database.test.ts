import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, afterAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { defaultEventSettings, type EventSettings } from "@/lib/event-settings";
import { generateEventSchedule } from "@/lib/event-schedule";
import type { Player } from "@/lib/tournament";

const db = new PGlite();
// gen_random_uuid is built into Postgres; this schema does not otherwise use
// pgcrypto. The optional extension installation is specific to hosted Supabase.
const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8").replace(
  "create extension if not exists pgcrypto;",
  "",
);

beforeAll(async () => {
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await db.exec(schema);
  // Model Supabase's default server grants in this disposable, in-memory database.
  await db.exec("grant all on all tables in schema public to service_role;");
}, 20000);
beforeEach(async () => {
  await db.exec(
    "delete from result_audit;delete from matches;delete from entries;delete from players;delete from tournaments;",
  );
});
afterAll(async () => {
  await db.close();
});

async function event(n: number, pools = 1) {
  const { rows } = await db.query<{ id: string }>(
    "insert into tournaments(name) values ('Database QA') returning id",
  );
  const id = rows[0].id,
    players: Player[] = [];
  for (let i = 0; i < n; i++) {
    const { rows: p } = await db.query<{ id: string }>(
      "insert into players(name) values ($1) returning id",
      [`Player ${i}`],
    );
    players.push({ id: p[0].id, name: `Player ${i}`, rating: null });
    await db.query(
      "insert into entries(tournament_id,player_id,created_at) values ($1,$2,'2026-01-01'::timestamptz + $3 * interval '1 second')",
      [id, p[0].id, i],
    );
  }
  const settings = {
    ...defaultEventSettings(),
    capacity: Math.max(n, 2 * pools),
    poolCount: pools,
  };
  await update(id, settings);
  return { id, players, settings };
}
const update = (id: string, settings: EventSettings) =>
  db.query("select update_tournament_settings($1,'Database QA','Test venue',$2::jsonb)", [
    id,
    JSON.stringify(settings),
  ]);
async function publish(
  id: string,
  players: Player[],
  settings: EventSettings,
  mutate?: (records: Record<string, unknown>[]) => void,
) {
  const records = generateEventSchedule(players, settings).map((m) => ({
    round: m.round,
    board: m.board,
    white_id: m.whiteId,
    black_id: m.blackId,
    pool: m.pool,
  }));
  mutate?.(records);
  return db.query("select publish_round_robin($1,$2::jsonb)", [
    id,
    JSON.stringify({ settings, matches: records }),
  ]);
}

describe("settings and publication on embedded Postgres", () => {
  it("corrects a completed result with audit history and rejects stale revisions", async () => {
    const e = await event(2);
    await publish(e.id, e.players, e.settings);
    const { rows } = await db.query<{ id: string }>("select id from matches");
    const id = rows[0].id;
    await db.query("select finalize_match($1,'1-0',null,'user_first_admin')", [id]);
    await db.query(
      "select correct_match($1,'1/2-1/2',null,'Confirmed signed draw','user_second_admin',1)",
      [id],
    );
    expect((await db.query("select result,revision from matches")).rows).toEqual([
      { result: "1/2-1/2", revision: 2 },
    ]);
    expect(
      (
        await db.query(
          "select old_result,result,reason,edited_by,revision from result_audit order by revision",
        )
      ).rows,
    ).toEqual([
      {
        old_result: null,
        result: "1-0",
        reason: "Initial result",
        edited_by: "user_first_admin",
        revision: 1,
      },
      {
        old_result: "1-0",
        result: "1/2-1/2",
        reason: "Confirmed signed draw",
        edited_by: "user_second_admin",
        revision: 2,
      },
    ]);
    await expect(
      db.query("select correct_match($1,'0-1',null,'Old browser value','user_first_admin',1)", [
        id,
      ]),
    ).rejects.toThrow(/Result changed/);
    expect((await db.query("select count(*)::int total from result_audit")).rows).toEqual([
      { total: 2 },
    ]);
    expect((await db.query("select status from tournaments")).rows).toEqual([
      { status: "completed" },
    ]);
  });
  it("publishes two pools and locks settings after publication", async () => {
    const e = await event(8, 2);
    await publish(e.id, e.players, e.settings);
    expect(
      (
        await db.query(
          "select pool_number,count(*)::int games from matches group by pool_number order by pool_number",
        )
      ).rows,
    ).toEqual([
      { pool_number: 1, games: 6 },
      { pool_number: 2, games: 6 },
    ]);
    await expect(update(e.id, { ...e.settings, minutes: 15 })).rejects.toThrow(/locked/);
  });
  it("rejects stale settings before publishing any games", async () => {
    const e = await event(4);
    await update(e.id, { ...e.settings, minutes: 15 });
    await expect(publish(e.id, e.players, e.settings)).rejects.toThrow(/Settings changed/);
    expect((await db.query("select count(*)::int total from matches")).rows).toEqual([
      { total: 0 },
    ]);
  });
  it("rejects cross-pool games and rolls back the whole schedule", async () => {
    const e = await event(8, 2);
    await expect(
      publish(e.id, e.players, e.settings, (records) => {
        records[0].black_id = e.players[1].id;
      }),
    ).rejects.toThrow(/same assigned pool/);
    expect((await db.query("select count(*)::int total from matches")).rows).toEqual([
      { total: 0 },
    ]);
    expect((await db.query("select status from tournaments")).rows).toEqual([
      { status: "registration" },
    ]);
  });
  it("does not lower capacity below enrolled players", async () => {
    const e = await event(4);
    await expect(update(e.id, { ...e.settings, capacity: 3 })).rejects.toThrow(
      /registered player count/,
    );
    expect((await db.query("select capacity from tournaments")).rows).toEqual([{ capacity: 4 }]);
  });
  it("records results, creates audit rows and completes the event", async () => {
    const e = await event(4);
    await publish(e.id, e.players, e.settings);
    const { rows: matches } = await db.query<{ id: string }>("select id from matches");
    for (const match of matches)
      await db.query("select finalize_match($1,'1/2-1/2',null,'user_test_admin')", [match.id]);
    expect((await db.query("select status from tournaments")).rows).toEqual([
      { status: "completed" },
    ]);
    expect((await db.query("select count(*)::int total from result_audit")).rows).toEqual([
      { total: 6 },
    ]);
  });
  it("denies direct anonymous reads and settings mutations", async () => {
    const e = await event(4);
    await db.exec("set role anon;");
    try {
      await expect(db.query("select * from players")).rejects.toThrow(/permission denied/);
      await expect(update(e.id, e.settings)).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role;");
    }
  });
  it("refuses the old prototype schema instead of changing it", async () => {
    await db.exec("create table sections (id int);");
    try {
      await expect(db.exec(schema)).rejects.toThrow(/OLD PROTOTYPE SCHEMA DETECTED/);
    } finally {
      await db.exec("drop table sections;");
    }
  });
});

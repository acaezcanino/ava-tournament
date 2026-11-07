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
  it("reapplies compatible schema upgrades without replacing edited snapshots or history", async () => {
    const e = await event(2);
    await db.query("select update_event_player($1,$2,'Historical Correction',null,'user_admin')", [
      e.id,
      e.players[0].id,
    ]);
    await db.exec(schema);
    expect(
      (
        await db.query(
          "select player_snapshot from entries where tournament_id=$1 and player_id=$2",
          [e.id, e.players[0].id],
        )
      ).rows,
    ).toEqual([{ player_snapshot: { name: "Historical Correction", rating: null } }]);
    expect((await db.query("select count(*)::int total from event_audit")).rows).toEqual([
      { total: 1 },
    ]);
  });
  it("snapshots registered names and edits only the current event", async () => {
    const e = await event(0);
    const {
      rows: [player],
    } = await db.query<{ id: string }>(
      "insert into players(name,rating,clerk_user_id) values ('Original Name',1400,'user_player') returning id",
    );
    await db.query("select register_existing_player($1,$2)", [e.id, player.id]);
    await db.query("select cancel_tournament($1,'Venue closed','user_admin','registration')", [
      e.id,
    ]);
    const next = await event(0);
    await db.query("select register_existing_player($1,$2)", [next.id, player.id]);
    await db.query("select update_event_player($1,$2,'Corrected Name',1500,'user_admin')", [
      next.id,
      player.id,
    ]);
    // Re-registration must not overwrite the organizer's correction.
    await db.query("select register_existing_player($1,$2)", [next.id, player.id]);
    expect(
      (await db.query("select player_snapshot from entries where tournament_id=$1", [e.id])).rows,
    ).toEqual([{ player_snapshot: { name: "Original Name", rating: 1400 } }]);
    expect(
      (await db.query("select player_snapshot from entries where tournament_id=$1", [next.id]))
        .rows,
    ).toEqual([{ player_snapshot: { name: "Corrected Name", rating: 1500 } }]);
    expect(
      (await db.query("select name,rating from players where id=$1", [player.id])).rows,
    ).toEqual([{ name: "Original Name", rating: 1400 }]);
    expect(
      (
        await db.query(
          "select edited_by,details->'old' as old,details->'new' as new from event_audit where action='player_updated'",
        )
      ).rows,
    ).toEqual([
      {
        edited_by: "user_admin",
        old: { name: "Original Name", rating: 1400 },
        new: { name: "Corrected Name", rating: 1500 },
      },
    ]);
  });
  it("locks participant edits after publication and validates scoped changes", async () => {
    const e = await event(4),
      player = e.players[0];
    await expect(
      db.query("select update_event_player($1,$2,'New Name',4001,'user_admin')", [e.id, player.id]),
    ).rejects.toThrow(/Invalid player/);
    await expect(
      db.query("select update_event_player($1,gen_random_uuid(),'New Name',null,'user_admin')", [
        e.id,
      ]),
    ).rejects.toThrow(/not registered/);
    await publish(e.id, e.players, e.settings);
    await expect(
      db.query("select update_event_player($1,$2,'New Name',null,'user_admin')", [e.id, player.id]),
    ).rejects.toThrow(/locked/);
    expect((await db.query("select count(*)::int total from event_audit")).rows).toEqual([
      { total: 0 },
    ]);
  });
  it("cancels under the event lock and preserves partially completed results", async () => {
    const e = await event(4);
    await publish(e.id, e.players, e.settings);
    const { rows: matches } = await db.query<{ id: string }>(
      "select id from matches order by round_number,board_number",
    );
    await db.query("select finalize_match($1,'1-0',null,'user_admin')", [matches[0].id]);
    const before = (await db.query("select * from matches order by id")).rows;
    await expect(
      db.query("select cancel_tournament($1,'Venue closed','user_admin','registration')", [e.id]),
    ).rejects.toThrow(/state changed/);
    await expect(
      db.query("select cancel_tournament($1,'x','user_admin','active')", [e.id]),
    ).rejects.toThrow(/5-500/);
    await db.query("select cancel_tournament($1,'Venue closed','user_admin','active')", [e.id]);
    expect((await db.query("select * from matches order by id")).rows).toEqual(before);
    expect((await db.query("select status,cancel_reason from tournaments")).rows).toEqual([
      { status: "cancelled", cancel_reason: "Venue closed" },
    ]);
    expect((await db.query("select action,edited_by,details from event_audit")).rows).toEqual([
      {
        action: "cancelled",
        edited_by: "user_admin",
        details: { previous_status: "active", reason: "Venue closed" },
      },
    ]);
    await expect(
      db.query("select finalize_match($1,'0-1',null,'user_admin')", [matches[1].id]),
    ).rejects.toThrow(/not active/);
    await expect(
      db.query("select correct_match($1,'0-1',null,'New score sheet','user_admin',1)", [
        matches[0].id,
      ]),
    ).rejects.toThrow(/cannot be edited/);
    await expect(update(e.id, e.settings)).rejects.toThrow(/locked/);
    await expect(
      db.query("select update_event_player($1,$2,'New Name',null,'user_admin')", [
        e.id,
        e.players[0].id,
      ]),
    ).rejects.toThrow(/locked/);
    await event(2); // The closed event remains present when the next one opens.
    expect((await db.query("select count(*)::int total from tournaments")).rows).toEqual([
      { total: 2 },
    ]);
  });
  it("allows only one open event and cannot cancel a completed event", async () => {
    const e = await event(2);
    await expect(
      db.query("insert into tournaments(name) values ('Second open event')"),
    ).rejects.toThrow(/tournaments_one_open_event/);
    await publish(e.id, e.players, e.settings);
    const {
      rows: [match],
    } = await db.query<{ id: string }>("select id from matches");
    await db.query("select finalize_match($1,'1/2-1/2',null,'user_admin')", [match.id]);
    await expect(
      db.query("select cancel_tournament($1,'Venue closed','user_admin','active')", [e.id]),
    ).rejects.toThrow(/Only an open/);
    await event(2);
  });
  it("denies direct client access to activity and the new lifecycle functions", async () => {
    const e = await event(2);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role};`);
      try {
        await expect(db.query("select * from event_audit")).rejects.toThrow(/permission denied/);
        await expect(
          db.query("select cancel_tournament($1,'Venue closed','user_admin','registration')", [
            e.id,
          ]),
        ).rejects.toThrow(/permission denied/);
        await expect(
          db.query("select update_event_player($1,$2,'New Name',null,'user_admin')", [
            e.id,
            e.players[0].id,
          ]),
        ).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec("reset role;");
      }
    }
  });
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
  it("starts a whole round once, in order, without touching results or pairings", async () => {
    const e = await event(8, 2);
    await expect(db.query("select start_round($1,1,'user_admin')", [e.id])).rejects.toThrow(
      /active/,
    );
    await publish(e.id, e.players, e.settings);
    await expect(db.query("select start_round($1,2,'user_admin')", [e.id])).rejects.toThrow(
      /earlier round/,
    );
    await expect(db.query("select start_round($1,99,'user_admin')", [e.id])).rejects.toThrow(
      /not found/,
    );
    await expect(db.query("select start_round(gen_random_uuid(),1,'user_admin')")).rejects.toThrow(
      /Tournament not found/,
    );
    const { rows: first } = await db.query<{ id: string }>(
      "select id from matches where round_number=1 order by pool_number,board_number",
    );
    await db.query("select finalize_match($1,'1-0',null,'user_admin')", [first[0].id]);
    const frozen =
      "select id,round_number,board_number,pool_number,white_player_id,black_player_id,result,pgn,revision from matches order by id";
    const before = (await db.query(frozen)).rows;
    const revisions = (await db.query("select * from result_audit order by id")).rows;
    await db.query("select start_round($1,1,'user_admin')", [e.id]);
    const started = (
      await db.query<{ n: number; pools: number }>(
        "select count(*)::int n,count(distinct pool_number)::int pools from matches where round_number=1 and started_at is not null",
      )
    ).rows[0];
    expect(started.n).toBe(first.length - 1);
    expect(started.pools).toBeGreaterThan(1);
    expect(
      (
        await db.query(
          "select count(*)::int n from matches where round_number>1 and started_at is not null",
        )
      ).rows,
    ).toEqual([{ n: 0 }]);
    expect((await db.query(frozen)).rows).toEqual(before);
    expect((await db.query("select * from result_audit order by id")).rows).toEqual(revisions);
    await expect(db.query("select start_round($1,1,'user_admin')", [e.id])).rejects.toThrow(
      /already started/,
    );
    expect((await db.query("select action,edited_by,description from event_audit")).rows).toEqual([
      { action: "round_started", edited_by: "user_admin", description: "Round 1 started." },
    ]);
    await db.query("select start_round($1,2,'user_admin')", [e.id]);
    await db.query("select cancel_tournament($1,'Venue closed','user_admin','active')", [e.id]);
    await expect(db.query("select start_round($1,3,'user_admin')", [e.id])).rejects.toThrow(
      /active/,
    );
    await db.exec(schema);
  });
  it("denies direct client access to start_round", async () => {
    const e = await event(2);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role};`);
      try {
        await expect(db.query("select start_round($1,1,'user_admin')", [e.id])).rejects.toThrow(
          /permission denied/,
        );
      } finally {
        await db.exec("reset role;");
      }
    }
  });
  it("undoes only the latest started round and never touches a saved result", async () => {
    const e = await event(4);
    await publish(e.id, e.players, e.settings);
    await db.query("select start_round($1,1,'user_admin')", [e.id]);
    const { rows: first } = await db.query<{ id: string }>(
      "select id from matches where round_number=1 order by board_number",
    );
    await db.query("select finalize_match($1,'1-0',null,'user_admin')", [first[0].id]);
    await db.query("select undo_round_start($1,1,'user_admin')", [e.id]);
    const { rows } = await db.query<{ result: string | null; started_at: string | null }>(
      "select result,started_at from matches where round_number=1 order by board_number",
    );
    expect(rows[0].result).toBe("1-0");
    expect(rows[0].started_at).not.toBeNull();
    expect(rows[1].result).toBeNull();
    expect(rows[1].started_at).toBeNull();
    const { rows: audit } = await db.query(
      "select action,edited_by from event_audit where tournament_id=$1 and action='round_start_undone'",
      [e.id],
    );
    expect(audit).toEqual([{ action: "round_start_undone", edited_by: "user_admin" }]);

    await expect(db.query("select undo_round_start($1,1,'user_admin')", [e.id])).rejects.toThrow(
      /no games in progress/,
    );
    await db.query("select start_round($1,1,'user_admin')", [e.id]);
    await db.query("select start_round($1,2,'user_admin')", [e.id]);
    await expect(db.query("select undo_round_start($1,1,'user_admin')", [e.id])).rejects.toThrow(
      /later round/,
    );
    await db.query("select undo_round_start($1,2,'user_admin')", [e.id]);
    await db.exec("set role anon;");
    try {
      await expect(db.query("select undo_round_start($1,1,'user_admin')", [e.id])).rejects.toThrow(
        /permission denied/,
      );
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

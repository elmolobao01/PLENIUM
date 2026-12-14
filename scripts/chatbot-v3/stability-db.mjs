import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const org = "11111111-1111-4111-8111-111111111111",
  actor = "22222222-2222-4222-8222-222222222222";
const query = async (s) => (await db.query(s)).rows;
const sql = readFileSync(
  "supabase/migrations/20261214_chatbot_estabilidade.sql",
  "utf8",
);
await db.exec(`create role anon;create role authenticated;create role service_role;
create table nexus_user_profiles(user_id uuid,active bool,profile text);
insert into nexus_user_profiles values('${actor}',true,'NEXUS_ROOT');
create table nexus_chatbot_inbound_jobs(id uuid default gen_random_uuid(),organization_id uuid,phone_number_id text,contact_phone text,message_id text,source_event_id uuid,state text default 'pending',attempts int default 0,lease_token uuid,leased_until timestamptz,reason text,created_at timestamptz default now(),updated_at timestamptz default now());
create table nexus_whatsapp_webhook_events(id uuid default gen_random_uuid(),organization_id uuid,phone_number_id text,event_payload jsonb,received_at timestamptz default now());
create table nexus_chatbot_handoff_ack(org uuid,channel text,contact text,source_meta text,state text,created_at timestamptz);
create table nexus_chatbot_routes_v3(org uuid,channel text,contact text,source text,kind text,created timestamptz);
create table nexus_chatbot_outbound_operations(organization_id uuid,idempotency_key text,status text,updated_at timestamptz);
create table nexus_chatbot_inbox_messages(organization_id uuid,channel text,contact text,meta_id text,direction text,sent_at timestamptz);
create table nexus_chatbot_human_threads(organization_id uuid,channel text,contact text,paused boolean,mode text);
create function nexus_chatbot_team_can_read(uuid,uuid,text,text) returns boolean language sql as $$select false$$;`);
const v3 = readFileSync("supabase/migrations/20261213_chatbot_v3.sql", "utf8");
await db.exec(
  v3.slice(
    v3.indexOf(
      "create or replace function public.nexus_chatbot_route_client_event",
    ),
    v3.indexOf("create or replace function public.nexus_chatbot_v3_can_assign"),
  ),
);
await db.exec(sql);
await db.exec(sql);
assert.match(
  (
    await query(
      "select pg_get_functiondef('nexus_chatbot_route_client_event(text)'::regprocedure) as ddl",
    )
  )[0].ddl,
  /dispatch_start/,
);
async function seed(id, contact, age = 0) {
  const msg = {
    id,
    from: contact,
    timestamp: String(Math.floor(Date.now() / 1000) - age),
  };
  const payload = {
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: { metadata: { phone_number_id: "12345" }, messages: [msg] },
          },
        ],
      },
    ],
  };
  const [row] =
    await query(`with e as (insert into nexus_whatsapp_webhook_events(organization_id,phone_number_id,event_payload) values('${org}','12345','${JSON.stringify(payload)}') returning id)
 insert into nexus_chatbot_inbound_jobs(organization_id,phone_number_id,contact_phone,message_id,source_event_id) select '${org}','12345','${contact}','${id}',id from e returning id`);
  await db.exec(
    `insert into nexus_chatbot_inbox_messages values('${org}','12345','${contact}','${id}','inbound',now())`,
  );
  return row.id;
}
const claim = (m, j = null, o = org) =>
  query(
    `select * from nexus_chatbot_claim_message('${o}','12345','${m}',${j ? "'" + j + "'" : "null"})`,
  );
const old = await seed("old", "5511999991111", 90000);
await seed("new", "5511999992222");
await seed("other", "5511999993333");
assert.equal((await claim("old")).length, 0);
assert.equal((await claim("old", old)).length, 0);
assert.equal((await claim("new", null, actor)).length, 0);
assert.equal((await claim("new")).length, 1);
assert.equal((await claim("new")).length, 0);
assert.equal((await claim("other")).length, 1);
const retry = await seed("retry", "5511999994444", 650);
assert.equal((await claim("retry")).length, 0);
assert.equal((await claim("retry", retry)).length, 1);
assert.equal((await claim("retry", retry)).length, 0);
const uncertain = await seed("uncertain", "5511999995555");
await db.exec(
  `insert into nexus_chatbot_outbound_operations values('${org}','chatbot:inbound:${org}:12345:uncertain','uncertain',now())`,
);
assert.equal((await claim("uncertain", uncertain)).length, 0);
assert.equal(
  (
    await query(
      `select * from nexus_chatbot_message_trace('${org}','${actor}')`,
    )
  ).length,
  5,
);
assert.equal(
  (await query(`select * from nexus_chatbot_message_trace('${org}','${org}')`))
    .length,
  0,
);
assert.equal(
  (await query("select * from nexus_chatbot_dispatch_log")).length,
  3,
);
assert.equal(
  (
    await query(
      "select has_function_privilege('authenticated','nexus_chatbot_claim_message(uuid,text,text,uuid)','execute') ok",
    )
  )[0].ok,
  false,
);
await db.close();
console.log("OK SQL");

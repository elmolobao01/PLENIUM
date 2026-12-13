import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = fs.readFileSync(
  "supabase/migrations/20261213_chatbot_v3.sql",
  "utf8",
);
const v = fs
  .readFileSync(process.env.PLENIUM_SQL_V2, "utf8")
  .replace(/\r/g, "")
  .split("\n");
const org = "11111111-1111-4111-8111-111111111111",
  actor = "22222222-2222-4222-8222-222222222222";
const run = async (s) => {
  try {
    return await db.exec(s);
  } catch (e) {
    console.log(
      e.message,
      e.where,
      e.detail,
      e.internalQuery,
      s.slice(+e.position - 60, +e.position + 120),
    );
    process.exit(1);
  }
};
const one = async (s) =>
  (await run("select (" + "select " + s + ") as val"))[0].rows[0].val;
await run(
  `create role anon;create role authenticated;create role service_role;create schema auth;create schema plenium_chatbot_private;
create table auth.users(id uuid,raw_user_meta_data jsonb);
create table nexus_chatbot_human_threads(organization_id uuid,channel text,contact text,mode text,owner_id uuid,lock_id uuid,paused bool default false);
create table nexus_chatbot_human_audit(id bigserial,organization_id uuid,channel text,contact text,actor uuid,target uuid,action text,occurred_at timestamptz default now());
create table nexus_chatbot_inbox_messages(organization_id uuid,channel text,contact text,meta_id text,direction text,sent_at timestamptz,body text);
create table nexus_user_profiles(user_id uuid,organization_id uuid,active bool,profile text,full_name text);
create table nexus_meta_whatsapp_connections(organization_id uuid,phone_number_id text,connection_status text,display_phone_number text);
create table nexus_whatsapp_webhook_events(organization_id uuid,phone_number_id text,event_payload jsonb,event_hash text);
create table nexus_chatbot_configs(organization_id uuid,active bool,faq jsonb);
create function nexus_chatbot_agent_display_name(uuid) returns text language sql as $$select null::text$$;
create table reservations(id text primary key);
create function nexus_chatbot_reserve_outbound(uuid,text) returns jsonb language plpgsql as $$begin insert into reservations values($2);return jsonb_build_object('allowed',true,'operation_id',gen_random_uuid(),'status','reserved');end$$;
create function nexus_chatbot_has_active_contract(uuid,text) returns boolean language sql as $$select true$$;
create function nexus_chatbot_human_gate(o uuid,c text,p text,l uuid,act text) returns boolean language plpgsql as $$begin
 if act='automatic' then update nexus_chatbot_human_threads set lock_id=l where organization_id=o and contact=p and mode<>'human';return found;
 elsif act='queue_human' then update nexus_chatbot_human_threads set mode='human',paused=true where organization_id=o and contact=p;
 insert into nexus_chatbot_human_audit(organization_id,channel,contact,action) values(o,c,p,act);
 else update nexus_chatbot_human_threads set lock_id=null where organization_id=o and contact=p;end if;return true;end$$;
create function plenium_chatbot_private.nexus_chatbot_human_manage_base(o uuid,c text,p text,a uuid,act text,d jsonb) returns jsonb language plpgsql as $$begin
 insert into nexus_chatbot_human_audit(organization_id,channel,contact,actor,action) values(o,c,p,a,act);
 update nexus_chatbot_human_threads set mode=case when act='close' then 'closed' else 'human' end where organization_id=o and contact=p; return '{"ok":true}';end$$;
insert into nexus_user_profiles values('${actor}','${org}',true,'MANAGER','Ana Teste');
insert into nexus_meta_whatsapp_connections values('${org}','12345','active','+55 71 99999-1234');
insert into nexus_chatbot_human_threads values('${org}','12345','5511999990000','automatic');
insert into nexus_chatbot_inbox_messages values('${org}','12345','5511999990000','1','inbound',now(),'Olá');
` +
    v.slice(1, 104).join("\n") +
    "\n" +
    v.slice(215, 300).join("\n") +
    "\n" +
    v.slice(463, 483).join("\n"),
);
await run(sql);
await run(sql);
const cmd = (c, d = {}, a = actor) =>
  one(
    `nexus_chatbot_team_settings('${org}','${a}','${c}','${JSON.stringify(d)}')`,
  );
const save = (settings) => cmd("policy", { settings });
const policy = {
  mode: "external",
  external: { name: "Ana", phone: "5571999995678" },
};
assert.ok(
  (await save({ ...policy, external: { name: "Ana", phone: "5571999991234" } }))
    .error,
);
assert.ok((await cmd("list", {}, org)).error);
assert.equal((await cmd("list")).agents[0].name, "Ana Teste");
assert.ok((await save(policy)).ok);
const ev = async (id, body) => {
  const event = {
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: "12345" },
              messages: [
                {
                  from: "5511999990000",
                  id,
                  text: { body },
                  timestamp: String(Math.floor(Date.now() / 1000) - 60),
                },
              ],
            },
          },
        ],
      },
    ],
  };
  await run(
    `insert into nexus_whatsapp_webhook_events values('${org}','12345','${JSON.stringify(event)}','${id}')`,
  );
  return one(`nexus_chatbot_route_client_event('${id}')`);
};
assert.equal(await ev("a", "atendente"), 1);
assert.equal(await one("nexus_chatbot_route_client_event('a')"), 0);
assert.match(
  await one("body from nexus_chatbot_handoff_ack"),
  /wa.me\/5571999995678/,
);
assert.equal(await one("paused from nexus_chatbot_human_threads"), false);
assert.ok((await save({ ...policy, mode: "hybrid", fallback: ["away"] })).ok);
assert.equal((await cmd("simulate", { context: {} })).outside, true);
assert.equal(await ev("b", "atendimento humano"), 1);
assert.ok(
  (await cmd("team", { name: "Comercial", settings: { method: "least" } })).ok,
);
const team = (await cmd("list")).teams[0].id;
const rule = { field: "subject", value: "preço", team };
assert.ok((await save({ rules: [rule, rule] })).error);
assert.ok(
  (await save({ rules: [rule], sendClose: true, closing: "Obrigado" })).ok,
);
assert.equal(await ev("c", "preço"), 0);
assert.equal(await ev("d", "atendente"), 1);
assert.equal(await one("team_id from nexus_chatbot_human_threads"), team);
assert.ok(
  (
    await cmd("agent", {
      id: actor,
      settings: { availability: "available", teams: [team], capacity: 1 },
    })
  ).ok,
);
await cmd("presence");
assert.equal(await one("owner_id from nexus_chatbot_human_threads"), actor);
assert.equal(
  await one(`nexus_chatbot_team_eligible('${org}','${actor}','${team}',true)`),
  false,
);
const manage = (act, d = {}) =>
  one(
    `nexus_chatbot_human_manage('${org}','12345','5511999990000','${actor}','${act}','${JSON.stringify(d)}')`,
  );
assert.ok(
  (
    await manage("transfer", {
      team: "00000000-0000-0000-0000-000000000000",
      reason: "teste",
    })
  ).ok,
);
assert.ok((await manage("close")).ok);
assert.ok((await manage("close")).error);
assert.equal(
  await one("count(*) from nexus_chatbot_handoff_ack where purpose='close'"),
  1,
);
assert.equal(await one("paused from nexus_chatbot_human_threads"), false);
assert.equal(
  await one(
    "nexus_chatbot_ack_claim((select id from nexus_chatbot_handoff_ack where purpose='close')) is not null",
  ),
  true,
);
assert.equal(
  await one(
    "nexus_chatbot_ack_claim((select id from nexus_chatbot_handoff_ack where purpose='close')) is null",
  ),
  true,
);
assert.equal(await one("count(*) from reservations"), 1);
await run(
  "update nexus_chatbot_handoff_ack set received_at=now()-interval '25 hours' where source_meta='a'",
);
assert.equal(
  await one(
    "nexus_chatbot_ack_claim((select id from nexus_chatbot_handoff_ack where source_meta='a')) is null",
  ),
  true,
);
assert.equal(await one("count(*) from reservations"), 1);
const m = await cmd("metrics");
assert.equal(m.external, 2);
assert.equal(m.received, 1);
assert.equal(m.active, 0);
assert.equal(
  await one(
    `nexus_chatbot_team_open('{"timezone":"UTC","exceptions":{"2026-12-25":false}}','2026-12-25 12:00Z')`,
  ),
  false,
);
assert.equal((await cmd("metrics", { mode: "external" })).volume.length, 0);
assert.equal((await cmd("metrics", { mode: "internal" })).external, 0);
assert.ok((await cmd("policy", { expected: null, settings: {} })).error);
assert.ok(
  (await cmd("simulate", { context: { subject: "preço" } })).team === team,
);
assert.equal(await one("count(*) from reservations"), 1);
assert.equal(
  await one(
    "has_function_privilege('anon','nexus_chatbot_team_settings(uuid,uuid,text,jsonb)','EXECUTE')",
  ),
  false,
);
assert.ok((await manage("reopen")).ok);
assert.ok((await manage("close")).ok);
await run(
  "update nexus_chatbot_teams set settings=jsonb_build_object('method','sequential')",
);
assert.equal(await ev("e", "preço"), 0);
assert.equal(await ev("f", "atendente"), 1);
assert.equal(await one("owner_id from nexus_chatbot_human_threads"), actor);
assert.ok((await manage("close")).ok);
assert.ok((await save({ method: "manual" })).ok);
assert.equal(await ev("g", "atendente"), 1);
assert.equal(await one("owner_id from nexus_chatbot_human_threads"), null);
assert.ok((await manage("assume")).ok);
console.log("OK", m);
await db.close();

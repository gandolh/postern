import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ACCOUNTS, Jmap, getMailboxes, loadDevEnv, mailboxPath } from "./lib.ts";
import type { DevAccount, MailboxInfo } from "./lib.ts";
import { accountLabels, allEmails, buildManifest, labelKey } from "./seed/fixtures.ts";
import type { LabelCounts, Manifest } from "./seed/fixtures.ts";
import type { MailboxRef, SeedEmail } from "./seed/types.ts";

const MANIFEST_PATH = join(import.meta.dirname, "seed", "manifest.json");
const IMPORT_BATCH = 100;
const UPLOAD_CONCURRENCY = 4;

const args = new Set(process.argv.slice(2));
const FORCE = args.has("--force");
const WRITE_MANIFEST = args.has("--write-manifest");

if (WRITE_MANIFEST) {
  const manifest = buildManifest();
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
  console.log(
    `wrote ${MANIFEST_PATH} (${manifest.accounts.alice.totalMessages} for alice, ${manifest.accounts.bob.totalMessages} for bob)`,
  );
  process.exit(0);
}

loadDevEnv();

function resolver(mailboxes: MailboxInfo[]): (ref: MailboxRef) => string {
  const byRole = new Map(mailboxes.filter((m) => m.role).map((m) => [m.role as string, m.id]));
  const byPath = new Map(mailboxes.map((m) => [mailboxPath(m, mailboxes), m.id]));
  return (ref) => {
    const id = ref.startsWith("label:") ? byPath.get(ref.slice("label:".length)) : byRole.get(ref);
    if (!id) throw new Error(`no mailbox for ${ref}; run \`npm run dev:mail\` to create the labels`);
    return id;
  };
}

function totalMail(mailboxes: MailboxInfo[]): number {
  return mailboxes.reduce((n, m) => n + m.totalEmails, 0);
}

function alreadySeeded(mailboxes: MailboxInfo[]): boolean {
  return totalMail(mailboxes) > 0;
}

async function uploadAll(jmap: Jmap, emails: SeedEmail[]): Promise<Map<string, string>> {
  const blobs = new Map<string, string>();
  let next = 0;
  async function worker(): Promise<void> {
    while (next < emails.length) {
      const i = next++;
      const e = emails[i] as SeedEmail;
      blobs.set(e.key, await jmap.upload(toCrlfBytes(e.build()), "message/rfc822"));
      if ((i + 1) % 250 === 0) process.stdout.write(`    uploaded ${i + 1}/${emails.length}\r`);
    }
  }
  await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, worker));
  if (emails.length >= 250) process.stdout.write("\n");
  return blobs;
}

function toCrlfBytes(message: string): Uint8Array {
  return Buffer.from(message.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n"), "latin1");
}

async function importAll(
  jmap: Jmap,
  emails: SeedEmail[],
  blobs: Map<string, string>,
  toId: (r: MailboxRef) => string,
): Promise<void> {
  for (let start = 0; start < emails.length; start += IMPORT_BATCH) {
    const batch = emails.slice(start, start + IMPORT_BATCH);
    const create: Record<string, unknown> = {};
    for (const e of batch) {
      const mailboxIds: Record<string, boolean> = {};
      for (const ref of e.mailboxes) mailboxIds[toId(ref)] = true;
      const keywords: Record<string, boolean> = {};
      for (const k of e.keywords) keywords[k] = true;
      create[e.key] = { blobId: blobs.get(e.key), mailboxIds, keywords, receivedAt: e.receivedAt.toISOString() };
    }
    const res = await jmap.one<{ created?: Record<string, unknown>; notCreated?: Record<string, { type: string }> }>(
      "Email/import",
      { emails: create },
    );
    if (res.notCreated && Object.keys(res.notCreated).length) {
      throw new Error(`Email/import failed for ${JSON.stringify(res.notCreated).slice(0, 500)}`);
    }
    process.stdout.write(`    imported ${Math.min(start + IMPORT_BATCH, emails.length)}/${emails.length}\r`);
  }
  process.stdout.write("\n");
}

async function seedAccount(account: DevAccount): Promise<boolean> {
  const jmap = await Jmap.connect(account);
  const mailboxes = await getMailboxes(jmap);
  if (!FORCE && alreadySeeded(mailboxes)) {
    console.log(
      `  ${account.email}: already has mail (${totalMail(mailboxes)} messages); skipping. Reset with \`npm run dev:mail:reset && npm run dev:mail\`, or re-run \`node dev/seed.ts --force\`.`,
    );
    return false;
  }
  const mine = allEmails().filter((e) => e.account === account.name);
  console.log(`  ${account.email}: ${mine.length} messages`);
  const toId = resolver(mailboxes);
  for (const e of mine) for (const ref of e.mailboxes) toId(ref);
  const blobs = await uploadAll(jmap, mine);
  await importAll(jmap, mine, blobs, toId);
  return true;
}

async function serverCounts(jmap: Jmap): Promise<Record<string, LabelCounts>> {
  const mailboxes = await getMailboxes(jmap);
  const toId = resolver(mailboxes);
  const byId = new Map(mailboxes.map((m) => [m.id, m]));
  const out: Record<string, LabelCounts> = {};
  for (const ref of accountLabels(account(jmap))) {
    const id = toId(ref);
    const mb = byId.get(id) as MailboxInfo;
    const starred = await jmap.one<{ total: number }>("Email/query", {
      filter: { inMailbox: id, hasKeyword: "$flagged" },
      calculateTotal: true,
      limit: 0,
    });
    out[labelKey(ref)] = {
      messages: mb.totalEmails,
      threads: mb.totalThreads,
      unreadMessages: mb.unreadEmails,
      unreadThreads: mb.unreadThreads,
      starredMessages: starred.total,
    };
  }
  return out;
}

function account(jmap: Jmap): DevAccount["name"] {
  return jmap.account.name;
}

function diffCounts(label: string, expected: LabelCounts, actual: LabelCounts): string[] {
  const problems: string[] = [];
  for (const key of Object.keys(expected) as Array<keyof LabelCounts>) {
    if (expected[key] !== actual[key])
      problems.push(`${label}.${key}: manifest ${expected[key]} vs server ${actual[key]}`);
  }
  return problems;
}

async function verify(manifest: Manifest): Promise<boolean> {
  let ok = true;
  for (const acct of ACCOUNTS) {
    const jmap = await Jmap.connect(acct);
    const actual = await serverCounts(jmap);
    const expected = manifest.accounts[acct.name].labels;
    const problems: string[] = [];
    for (const label of Object.keys(expected)) {
      problems.push(...diffCounts(label, expected[label] as LabelCounts, actual[label] as LabelCounts));
    }
    if (problems.length) {
      ok = false;
      console.error(`  ${acct.email}: MISMATCH`);
      for (const p of problems) console.error(`    ${p}`);
    } else {
      const inbox = expected["inbox"] as LabelCounts;
      console.log(`  ${acct.email}: ok (Inbox ${inbox.messages} messages, ${inbox.threads} conversations)`);
    }
  }
  return ok;
}

console.log("Seeding the dev mailboxes ...");
let imported = false;
for (const acct of ACCOUNTS) imported = (await seedAccount(acct)) || imported;

console.log("Verifying against dev/seed/manifest.json ...");
let manifest: Manifest;
try {
  const mod = await import("./seed/manifest.json", { with: { type: "json" } });
  manifest = mod.default;
} catch {
  console.error("error: dev/seed/manifest.json is missing. Generate it with `node dev/seed.ts --write-manifest`.");
  process.exit(1);
}
const passed = await verify(manifest);
if (!passed) {
  if (imported) {
    console.error(
      "\nA fresh import does not match the manifest. If you changed the fixtures, regenerate it alongside a clean reseed:\n" +
        "  npm run dev:mail:reset && npm run dev:mail && node dev/seed.ts --write-manifest\n" +
        "Otherwise this is a real bug in the seed; do not commit a manifest that does not match a clean import.",
    );
    process.exit(1);
  }
  console.warn(
    "\nThe mailboxes have drifted from the manifest since they were seeded (this is normal while developing).\n" +
      "Restore the clean baseline with: npm run dev:mail:reset && npm run dev:mail && npm run dev:seed",
  );
  process.exit(0);
}
console.log("Done. The dev mailboxes match the manifest.");

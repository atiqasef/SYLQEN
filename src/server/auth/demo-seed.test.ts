import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";

import { refreshDemoDates, seedDemoWorkspace } from "@/server/auth/demo-seed";
import { getDb, setMongoClientForTests } from "@/server/db/mongodb";

describe("seedDemoWorkspace", () => {
  let memory: MongoMemoryServer;
  let client: MongoClient;

  beforeAll(async () => {
    process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/sylqen-demo-seed-test";
    memory = await MongoMemoryServer.create();
    client = new MongoClient(memory.getUri());
    await client.connect();
    setMongoClientForTests(client);
  }, 60_000);

  afterAll(async () => {
    await client.close();
    await memory.stop();
    setMongoClientForTests(undefined);
    delete process.env.MONGODB_URI;
  });

  beforeEach(async () => {
    await getDb().dropDatabase();
  });

  it("keeps invoice totals, payments and statuses consistent", async () => {
    expect(await seedDemoWorkspace({ workspaceId: "ws", userId: "u" })).toBe(
      true,
    );

    const invoices = await getDb().collection("invoices").find().toArray();
    const payments = await getDb().collection("payments").find().toArray();
    expect(invoices.length).toBeGreaterThan(0);

    for (const invoice of invoices) {
      const paid = payments
        .filter((payment) => payment.invoiceId === invoice._id.toHexString())
        .reduce((sum, payment) => sum + payment.amount, 0);
      if (invoice.status === "paid") expect(paid).toBe(invoice.total);
      else expect(paid).toBeLessThan(invoice.total);
      if (invoice.status === "draft") expect(paid).toBe(0);
    }
  });

  it("seeds once even when two demo sign-ins race", async () => {
    const input = { workspaceId: "ws", userId: "u" };
    const results = await Promise.all([
      seedDemoWorkspace(input),
      seedDemoWorkspace(input),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await seedDemoWorkspace(input)).toBe(false);
    expect(await getDb().collection("customers").countDocuments()).toBe(6);
  });

  it("leaves a workspace with existing records alone", async () => {
    await getDb()
      .collection("customers")
      .insertOne({ workspaceId: "ws", name: "Existing" });

    expect(await seedDemoWorkspace({ workspaceId: "ws", userId: "u" })).toBe(
      false,
    );
    expect(await getDb().collection("customers").countDocuments()).toBe(1);
    expect(await getDb().collection("invoices").countDocuments()).toBe(0);
  });

  it("moves the sample dates forward once per day", async () => {
    const workspaceId = "ws";
    await seedDemoWorkspace({
      workspaceId,
      userId: "u",
      now: new Date("2026-12-20T10:00:00Z"),
    });
    const invoices = getDb().collection("invoices");
    const draft = { status: "draft" };
    expect((await invoices.findOne(draft))?.issueDate).toEqual(
      new Date("2026-12-20"),
    );

    const now = new Date("2027-01-02T01:00:00Z");
    const results = await Promise.all([
      refreshDemoDates({ workspaceId, now }),
      refreshDemoDates({ workspaceId, now }),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await invoices.findOne(draft))?.issueDate).toEqual(
      new Date("2027-01-02"),
    );
    expect(await refreshDemoDates({ workspaceId, now })).toBe(false);
  });

  it("does not move dates in a workspace it did not seed", async () => {
    await getDb()
      .collection("invoices")
      .insertOne({ workspaceId: "ws", issueDate: new Date("2026-01-01") });

    expect(await refreshDemoDates({ workspaceId: "ws" })).toBe(false);
    expect((await getDb().collection("invoices").findOne())?.issueDate).toEqual(
      new Date("2026-01-01"),
    );
  });
});

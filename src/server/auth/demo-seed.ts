import "server-only";

import { getDb } from "@/server/db/mongodb";
import { insertCustomer } from "@/server/customers/repository";
import type { CustomerDocument } from "@/server/customers/types";
import {
  allocateInvoiceNumber,
  insertInvoice,
} from "@/server/invoices/repository";
import { insertPayment } from "@/server/payments/repository";
import { insertProduct } from "@/server/products/repository";
import type { ProductDocument } from "@/server/products/types";
import { insertProject } from "@/server/projects/repository";
import type { InvoiceStatus } from "@/features/invoices/schemas";
import type { PaymentMethod } from "@/features/payments/schemas";
import type { ProjectStatus } from "@/features/projects/schemas";

const CURRENCY = "USD";
const DAY_MS = 24 * 60 * 60 * 1000;

const CUSTOMERS = [
  ["Maya Thornton", "maya@northwind-studio.example", "Northwind Studio"],
  ["Owen Pratt", "owen@harborlane.example", "Harbor Lane Coffee"],
  ["Lena Fischer", "lena@fischer-bau.example", "Fischer Bau"],
  ["Samir Haddad", "samir@cedarclinic.example", "Cedar Clinic"],
  ["Grace Liu", "grace@papertrail.example", "Papertrail Books"],
  ["Tom Becker", "tom@ridgecycles.example", "Ridge Cycles"],
] as const;

const PRODUCTS = [
  ["Website build", "WEB-BUILD", 1800, "project"],
  ["Monthly care plan", "CARE-MO", 150, "month"],
  ["Checkout integration", "INT-CHECKOUT", 620, "project"],
  ["Performance audit", "AUDIT-PERF", 340, "report"],
  ["Development hour", "DEV-HOUR", 45, "hour"],
] as const;

type SeedProject = [string, number, ProjectStatus, number, number];

/** name, customer index, status, start offset, due offset (days from today) */
const PROJECTS: SeedProject[] = [
  ["Studio site rebuild", 0, "active", -24, 18],
  ["Online ordering", 1, "active", -12, 30],
  ["Booking calendar", 3, "planning", 4, 46],
  ["Shop checkout fix", 5, "completed", -52, -20],
];

type SeedInvoice = {
  customer: number;
  status: InvoiceStatus;
  issued: number;
  due: number;
  lines: Array<[product: number, quantity: number]>;
  payments: Array<[amount: number, day: number, method: PaymentMethod]>;
};

/** Paid invoices are fully covered by payments; every other balance stays open. */
const INVOICES: SeedInvoice[] = [
  {
    customer: 5,
    status: "paid",
    issued: -58,
    due: -44,
    lines: [[2, 1]],
    payments: [[620, -47, "card"]],
  },
  {
    customer: 0,
    status: "paid",
    issued: -41,
    due: -27,
    lines: [
      [3, 1],
      [4, 6],
    ],
    payments: [[610, -30, "bank_transfer"]],
  },
  {
    customer: 0,
    status: "paid",
    issued: -23,
    due: -9,
    lines: [[0, 1]],
    payments: [
      [900, -21, "bank_transfer"],
      [900, -10, "bank_transfer"],
    ],
  },
  {
    customer: 1,
    status: "sent",
    issued: -12,
    due: 6,
    lines: [
      [0, 1],
      [2, 1],
    ],
    payments: [[1200, -8, "card"]],
  },
  {
    customer: 4,
    status: "overdue",
    issued: -26,
    due: -5,
    lines: [[3, 1]],
    payments: [],
  },
  {
    customer: 2,
    status: "paid",
    issued: -15,
    due: -1,
    lines: [[4, 14]],
    payments: [[630, -4, "bank_transfer"]],
  },
  {
    customer: 3,
    status: "sent",
    issued: -3,
    due: 11,
    lines: [[1, 3]],
    payments: [],
  },
  {
    customer: 5,
    status: "draft",
    issued: 0,
    due: 14,
    lines: [
      [1, 1],
      [4, 4],
    ],
    payments: [],
  },
];

function isDuplicateKeyError(error: unknown) {
  return (error as { code?: unknown } | null)?.code === 11000;
}

/** Seed tables refer to each other by index; fail loudly if one points nowhere. */
function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined)
    throw new Error(`Demo seed index ${index} is missing`);
  return item;
}

/**
 * Fill an empty demo workspace with sample records so Explore Demo has something to show.
 * Never touches a workspace that already has customers or invoices, and a claim document
 * keeps two simultaneous demo sign-ins from seeding twice.
 */
export async function seedDemoWorkspace(options: {
  workspaceId: string;
  userId: string;
  now?: Date;
}): Promise<boolean> {
  const { workspaceId } = options;
  const now = options.now ?? new Date();
  const base = { workspaceId, createdByUserId: options.userId };
  const day = (offset: number) =>
    new Date(now.getTime() + offset * DAY_MS).toISOString().slice(0, 10);

  const db = getDb();
  const [customer, invoice] = await Promise.all([
    db.collection("customers").findOne({ workspaceId }),
    db.collection("invoices").findOne({ workspaceId }),
  ]);
  if (customer || invoice) return false;

  try {
    await db
      .collection<{ _id: string; createdAt: Date }>("demo_seeds")
      .insertOne({ _id: workspaceId, createdAt: now });
  } catch (error) {
    if (isDuplicateKeyError(error)) return false;
    throw error;
  }

  const customers: CustomerDocument[] = [];
  for (const [name, email, company] of CUSTOMERS) {
    customers.push(await insertCustomer({ ...base, name, email, company }));
  }

  const products: ProductDocument[] = [];
  for (const [name, sku, price, unit] of PRODUCTS) {
    products.push(
      await insertProduct({
        ...base,
        name,
        sku,
        price,
        unit,
        currency: CURRENCY,
      }),
    );
  }

  for (const [name, customerIndex, status, start, due] of PROJECTS) {
    await insertProject({
      ...base,
      name,
      status,
      clientName: at(customers, customerIndex).company,
      startDate: day(start),
      dueDate: day(due),
    });
  }

  for (const seed of INVOICES) {
    const billed = at(customers, seed.customer);
    const lineItems = seed.lines.map(([productIndex, quantity]) => {
      const product = at(products, productIndex);
      return {
        productId: product._id.toHexString(),
        productNameSnapshot: product.name,
        skuSnapshot: product.sku,
        quantity,
        unitPrice: product.price,
        lineTotal: product.price * quantity,
      };
    });
    // Sample prices are whole dollars, so plain addition is exact here.
    const total = lineItems.reduce((sum, line) => sum + line.lineTotal, 0);

    const created = await insertInvoice({
      ...base,
      invoiceNumber: await allocateInvoiceNumber(workspaceId),
      customerId: billed._id.toHexString(),
      customerNameSnapshot: billed.name,
      status: seed.status,
      issueDate: day(seed.issued),
      dueDate: day(seed.due),
      currency: CURRENCY,
      lineItems,
      subtotal: total,
      total,
    });

    for (const [amount, paidOn, method] of seed.payments) {
      await insertPayment({
        ...base,
        invoiceId: created._id.toHexString(),
        invoiceNumberSnapshot: created.invoiceNumber,
        customerId: created.customerId,
        customerNameSnapshot: created.customerNameSnapshot,
        amount,
        currency: CURRENCY,
        paymentDate: day(paidOn),
        method,
      });
    }
  }

  return true;
}

/**
 * Move the sample records forward so the demo always looks recent. Runs at most
 * once per day, and only on a workspace that seedDemoWorkspace filled.
 */
export async function refreshDemoDates(options: {
  workspaceId: string;
  now?: Date;
}): Promise<boolean> {
  const { workspaceId } = options;
  const now = options.now ?? new Date();
  const db = getDb();
  const seeds = db.collection<{ _id: string; createdAt: Date }>("demo_seeds");

  const seed = await seeds.findOne({ _id: workspaceId });
  if (!seed) return false;
  const utcDay = (date: Date) => Math.floor(date.getTime() / DAY_MS);
  const days = utcDay(now) - utcDay(seed.createdAt);
  if (days < 1) return false;

  // Matching on the old date means only one of several sign-ins moves the records.
  const claimed = await seeds.updateOne(
    { _id: workspaceId, createdAt: seed.createdAt },
    { $set: { createdAt: now } },
  );
  if (claimed.modifiedCount === 0) return false;

  const dateFields = {
    customers: [],
    products: [],
    projects: ["startDate", "dueDate"],
    invoices: ["issueDate", "dueDate"],
    payments: ["paymentDate"],
  };
  await Promise.all(
    Object.entries(dateFields).map(([name, fields]) => {
      const moved = ["createdAt", "updatedAt", ...fields].map((field) => [
        field,
        { $dateAdd: { startDate: `$${field}`, unit: "day", amount: days } },
      ]);
      return db
        .collection(name)
        .updateMany({ workspaceId }, [{ $set: Object.fromEntries(moved) }]);
    }),
  );

  return true;
}

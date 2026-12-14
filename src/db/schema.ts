import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type Factor = { label: string; delta: number; note: string };

export const carriers = pgTable(
  "carriers",
  {
    id: serial("id").primaryKey(),
    dotNumber: text("dot_number").unique(),
    mcNumber: text("mc_number"),
    legalName: text("legal_name").notNull(),
    dbaName: text("dba_name"),
    officer: text("officer"),
    address: text("address"),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),
    phone: text("phone"),
    cell: text("cell"),
    email: text("email"),
    usdotStatus: text("usdot_status").default("A"), // A active / I inactive
    mcStatus: text("mc_status"), // A / I / null
    outOfService: boolean("out_of_service").default(false).notNull(),
    mcs150Date: text("mcs150_date"),
    fleetSize: integer("fleet_size").default(0).notNull(),
    drivers: integer("drivers").default(0).notNull(),
    operationClass: text("operation_class"),
    equipment: text("equipment"), // comma separated
    source: text("source").default("manual").notNull(),

    // analysis output
    phoneType: text("phone_type"),
    phoneNormalized: text("phone_normalized"),
    phoneValid: boolean("phone_valid").default(false).notNull(),
    emailStatus: text("email_status"), // valid | role | free | disposable | typo | invalid | no_mx | none
    emailMx: text("email_mx"), // ok | none | unchecked
    score: integer("score").default(0).notNull(),
    tier: text("tier").default("dont_contact").notNull(),
    bestChannel: text("best_channel").default("none").notNull(),
    confidence: integer("confidence").default(0).notNull(),
    factors: jsonb("factors").$type<Factor[]>().default([]).notNull(),

    lastContactedAt: timestamp("last_contacted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("carriers_score_idx").on(t.score),
    index("carriers_state_idx").on(t.state),
    index("carriers_phone_idx").on(t.phoneNormalized),
  ],
);

export const calls = pgTable("calls", {
  id: serial("id").primaryKey(),
  carrierId: integer("carrier_id")
    .notNull()
    .references(() => carriers.id, { onDelete: "cascade" }),
  channel: text("channel").default("phone").notNull(), // phone | sms | email
  outcome: text("outcome").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const loads = pgTable("loads", {
  id: serial("id").primaryKey(),
  reference: text("reference"),
  originCity: text("origin_city"),
  originState: text("origin_state").notNull(),
  destCity: text("dest_city"),
  destState: text("dest_state").notNull(),
  equipment: text("equipment"),
  weight: integer("weight"),
  rate: real("rate"),
  pickupDate: text("pickup_date"),
  status: text("status").default("open").notNull(), // open | assigned | delivered
  carrierId: integer("carrier_id").references(() => carriers.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const jobs = pgTable("jobs", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  status: text("status").default("queued").notNull(), // queued | running | completed | stopped | failed
  params: jsonb("params").$type<Record<string, unknown>>().default({}).notNull(),
  scanned: integer("scanned").default(0).notNull(),
  created: integer("created").default(0).notNull(),
  updated: integer("updated").default(0).notNull(),
  skipped: integer("skipped").default(0).notNull(),
  errors: integer("errors").default(0).notNull(),
  stopRequested: boolean("stop_requested").default(false).notNull(),
  log: jsonb("log").$type<string[]>().default([]).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  finishedAt: timestamp("finished_at"),
});

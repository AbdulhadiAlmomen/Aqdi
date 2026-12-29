import { boolean, customType, date, index, integer, numeric, pgTable, text, timestamp, uniqueIndex, type AnyPgColumn } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const newId = () => crypto.randomUUID();

// ---- Accounts (managed by Better Auth: users, sessions, accounts, verifications) ----

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

// One row per way of signing in. For email + password, `password` holds the argon2id hash.
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

// ---- Offices ----

// The paying account. Buildings, units, tenants and contracts hang off office_id.
export const offices = pgTable("offices", {
  id: text("id").primaryKey().$defaultFn(newId),
  name: text("name").notNull(),
  // Set when a subscription payment succeeds (lib/billing.ts). Free offices can import up to FREE_CONTRACT_LIMIT contracts.
  paid: boolean("paid").notNull().default(false),
  paidUnits: integer("paid_units"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  phone: text("phone"),
  city: text("city"),
  // A cost a staff member adds above this amount (SAR) waits for approval. Null: nothing waits.
  approvalLimit: numeric("approval_limit", { precision: 12, scale: 2 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const MEMBERSHIP_ROLES = ["admin", "staff"] as const;

// Who belongs to which office, and as what. Every office-owned row carries office_id.
export const memberships = pgTable(
  "memberships",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: text("office_id")
      .notNull()
      .references(() => offices.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: MEMBERSHIP_ROLES }).notNull().default("admin"),
    // Staff limited to the buildings in building_assignments. False: all of the office's buildings.
    limited: boolean("limited").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("memberships_office_user_idx").on(t.officeId, t.userId),
    index("memberships_user_id_idx").on(t.userId),
  ],
);

// ---- Properties and leases (all office-owned: every row carries office_id) ----

const officeId = () =>
  text("office_id")
    .notNull()
    .references(() => offices.id, { onDelete: "cascade" });

// One building per title deed (or, without a deed number, per national address).
export const buildings = pgTable(
  "buildings",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    city: text("city"),
    district: text("district"),
    street: text("street"),
    buildingNumber: text("building_number"),
    postalCode: text("postal_code"),
    additionalNumber: text("additional_number"),
    deedNumber: text("deed_number"),
    ownerId: text("owner_id").references((): AnyPgColumn => owners.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("buildings_office_idx").on(t.officeId)],
);

export const units = pgTable(
  "units",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    buildingId: text("building_id")
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
    unitNumber: text("unit_number").notNull(),
    unitType: text("unit_type"),
    floor: text("floor"),
    areaSqm: numeric("area_sqm", { precision: 10, scale: 2 }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("units_building_number_idx").on(t.buildingId, t.unitNumber), index("units_office_idx").on(t.officeId)],
);

export const ID_TYPES = ["national_id", "iqama", "other"] as const;

// Only the last 4 digits of the ID or iqama number are ever stored.
export const tenants = pgTable(
  "tenants",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    name: text("name").notNull(),
    nationality: text("nationality"),
    idType: text("id_type", { enum: ID_TYPES }).notNull(),
    idLast4: text("id_last4").notNull(),
    mobile: text("mobile").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("tenants_office_idx").on(t.officeId)],
);

export const PAYMENT_CYCLES = ["monthly", "quarterly", "semi_annual", "annual", "other"] as const;

export const contracts = pgTable(
  "contracts",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    unitId: text("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    contractNumber: text("contract_number").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    annualRent: numeric("annual_rent", { precision: 12, scale: 2 }).notNull(),
    paymentCycle: text("payment_cycle", { enum: PAYMENT_CYCLES }).notNull(),
    source: text("source").notNull().default("ejar_import"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("contracts_office_number_idx").on(t.officeId, t.contractNumber), index("contracts_unit_idx").on(t.unitId)],
);

export const installments = pgTable(
  "installments",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    contractId: text("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  },
  (t) => [index("installments_contract_idx").on(t.contractId)],
);

// ---- Running the office: people, requests, tasks, messages, costs, files (all office-owned) ----

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({ dataType: () => "bytea" });
const memberRef = (name: string) => text(name).references(() => memberships.id, { onDelete: "set null" });
const buildingRef = () => text("building_id").references(() => buildings.id, { onDelete: "cascade" });

// The buildings a limited staff member can see (memberships.limited).
export const buildingAssignments = pgTable(
  "building_assignments",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    membershipId: text("membership_id")
      .notNull()
      .references(() => memberships.id, { onDelete: "cascade" }),
    buildingId: text("building_id")
      .notNull()
      .references(() => buildings.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("building_assignments_member_building_idx").on(t.membershipId, t.buildingId)],
);

// A one-time link for joining the office. Only the token's hash is stored.
export const teamInvites = pgTable(
  "team_invites",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    role: text("role", { enum: MEMBERSHIP_ROLES }).notNull().default("staff"),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("team_invites_office_idx").on(t.officeId)],
);

// Property owners the office manages buildings for.
export const owners = pgTable(
  "owners",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    name: text("name").notNull(),
    mobile: text("mobile"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("owners_office_idx").on(t.officeId)],
);

// A tenant's private page. The link's token is looked up by hash; an encrypted copy lets the office
// copy the link again. The last 4 ID digits are asked on first open; too many wrong tries lock it.
export const tenantAccess = pgTable(
  "tenant_access",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    tenantId: text("tenant_id")
      .notNull()
      .unique()
      .references(() => tenants.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    tokenEnc: text("token_enc").notNull(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lastOpenedAt: timestamp("last_opened_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("tenant_access_office_idx").on(t.officeId)],
);

export const REQUEST_CATEGORIES = ["ac", "plumbing", "electrical", "appliance", "complaint", "other"] as const;
export const REQUEST_STATUSES = ["new", "assigned", "in_progress", "done", "cancelled"] as const;

export const maintenanceRequests = pgTable(
  "maintenance_requests",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    unitId: text("unit_id")
      .notNull()
      .references(() => units.id, { onDelete: "cascade" }),
    tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    category: text("category", { enum: REQUEST_CATEGORIES }).notNull(),
    description: text("description").notNull(),
    preferredTime: text("preferred_time"),
    status: text("status", { enum: REQUEST_STATUSES }).notNull().default("new"),
    assigneeId: memberRef("assignee_id"),
    scheduledFor: date("scheduled_for", { mode: "string" }),
    rating: integer("rating"),
    ratingNote: text("rating_note"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("maintenance_office_status_idx").on(t.officeId, t.status), index("maintenance_unit_idx").on(t.unitId)],
);

// What happened on a request, in order. `status` is set when the event changed it.
export const requestEvents = pgTable(
  "request_events",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    requestId: text("request_id")
      .notNull()
      .references(() => maintenanceRequests.id, { onDelete: "cascade" }),
    actor: text("actor").notNull(),
    status: text("status", { enum: REQUEST_STATUSES }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("request_events_request_idx").on(t.requestId)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    buildingId: buildingRef(),
    title: text("title").notNull(),
    details: text("details"),
    assigneeId: memberRef("assignee_id"),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("tasks_office_due_idx").on(t.officeId, t.dueDate)],
);

// To one building, or to all of them when building_id is null.
export const announcements = pgTable(
  "announcements",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    buildingId: buildingRef(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("announcements_office_idx").on(t.officeId, t.createdAt)],
);

// One conversation per tenant. read_at: when the other side opened it.
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    tenantId: text("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    fromTenant: boolean("from_tenant").notNull(),
    author: text("author").notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("chat_messages_tenant_idx").on(t.officeId, t.tenantId, t.createdAt)],
);

export const RENEWAL_STATUSES = ["sent", "accepted", "declined", "withdrawn"] as const;

export const renewalOffers = pgTable(
  "renewal_offers",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    contractId: text("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    newRent: numeric("new_rent", { precision: 12, scale: 2 }).notNull(),
    newStart: date("new_start", { mode: "string" }).notNull(),
    newEnd: date("new_end", { mode: "string" }).notNull(),
    note: text("note"),
    status: text("status", { enum: RENEWAL_STATUSES }).notNull().default("sent"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("renewal_offers_contract_idx").on(t.contractId)],
);

// A tenant leaving: the date and the handover checklist. One per contract.
export const moveOuts = pgTable(
  "move_outs",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    contractId: text("contract_id")
      .notNull()
      .unique()
      .references(() => contracts.id, { onDelete: "cascade" }),
    moveOutDate: date("move_out_date", { mode: "string" }).notNull(),
    inspected: boolean("inspected").notNull().default(false),
    keysReturned: boolean("keys_returned").notNull().default(false),
    depositSettled: boolean("deposit_settled").notNull().default(false),
    ejarClosed: boolean("ejar_closed").notNull().default(false),
    byTenant: boolean("by_tenant").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("move_outs_office_idx").on(t.officeId)],
);

export const COST_CATEGORIES = ["maintenance", "purchase", "subscription", "utilities", "other"] as const;
export const COST_STATUSES = ["logged", "pending", "approved", "rejected"] as const;

export const costs = pgTable(
  "costs",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    buildingId: buildingRef(),
    requestId: text("request_id").references(() => maintenanceRequests.id, { onDelete: "set null" }),
    category: text("category", { enum: COST_CATEGORIES }).notNull(),
    description: text("description").notNull(),
    vendor: text("vendor"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    costDate: date("cost_date", { mode: "string" }).notNull(),
    status: text("status", { enum: COST_STATUSES }).notNull().default("logged"),
    createdBy: text("created_by").notNull(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    // A link the property owner can approve or reject from, without an account.
    approvalHash: text("approval_hash").unique(),
    approvalEnc: text("approval_enc"),
    createdAt: createdAt(),
  },
  (t) => [index("costs_office_date_idx").on(t.officeId, t.costDate), index("costs_request_idx").on(t.requestId)],
);

export const FILE_KINDS = ["contract", "receipt", "photo", "deed", "other"] as const;

// Uploaded files. `data` is encrypted (lib/crypto.ts); it's read only by the download routes.
export const files = pgTable(
  "files",
  {
    id: text("id").primaryKey().$defaultFn(newId),
    officeId: officeId(),
    kind: text("kind", { enum: FILE_KINDS }).notNull(),
    name: text("name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    buildingId: buildingRef(),
    tenantId: text("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
    requestId: text("request_id").references(() => maintenanceRequests.id, { onDelete: "cascade" }),
    costId: text("cost_id").references(() => costs.id, { onDelete: "cascade" }),
    sharedWithTenant: boolean("shared_with_tenant").notNull().default(false),
    uploadedBy: text("uploaded_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("files_office_idx").on(t.officeId, t.createdAt), index("files_request_idx").on(t.requestId), index("files_cost_idx").on(t.costId)],
);

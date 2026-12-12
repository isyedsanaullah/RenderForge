CREATE SEQUENCE "public"."invoice_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "admin_recovery_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"admin_id" uuid NOT NULL,
	"totp_verified_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"ip" "inet",
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"totp_secret_enc" text,
	"totp_last_step" bigint,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"actor" text DEFAULT 'admin' NOT NULL,
	"admin_id" uuid,
	"action" text NOT NULL,
	"shop_id" uuid,
	"details" jsonb,
	"ip" "inet",
	"request_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_logs_actor_chk" CHECK ("audit_logs"."actor" in ('admin','system'))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_no" text NOT NULL,
	"shop_id" uuid NOT NULL,
	"amount_paisa" bigint NOT NULL,
	"method" text NOT NULL,
	"reference" text,
	"period_from" date NOT NULL,
	"period_to" date NOT NULL,
	"notes" text,
	"recorded_by" uuid NOT NULL,
	"voided_at" timestamp with time zone,
	"void_reason" text,
	"voided_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_invoice_no_unique" UNIQUE("invoice_no"),
	CONSTRAINT "payments_amount_paisa_chk" CHECK ("payments"."amount_paisa" > 0),
	CONSTRAINT "payments_method_chk" CHECK ("payments"."method" in ('cash','jazzcash','easypaisa','bank','raast','other')),
	CONSTRAINT "payments_period_chk" CHECK ("payments"."period_to" > "payments"."period_from")
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"price_paisa" bigint NOT NULL,
	"billing_cycle" text NOT NULL,
	"limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "plans_product_slug_uniq" UNIQUE("product","slug"),
	CONSTRAINT "plans_price_paisa_chk" CHECK ("plans"."price_paisa" >= 0),
	CONSTRAINT "plans_billing_cycle_chk" CHECK ("plans"."billing_cycle" in ('monthly','yearly'))
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product" text NOT NULL,
	"external_id" text,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"owner_name" text,
	"owner_cnic_enc" text,
	"owner_cnic_last4" text,
	"owner_phone" text,
	"owner_email" text NOT NULL,
	"logo_url" text,
	"status" text NOT NULL,
	"status_reason" text,
	"plan_id" uuid,
	"trial_ends_at" date,
	"paid_until" date,
	"is_protected" boolean DEFAULT false NOT NULL,
	"sync_state" text DEFAULT 'ok' NOT NULL,
	"last_sync_error" text,
	"last_synced_at" timestamp with time zone,
	"db_label" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shops_product_slug_uniq" UNIQUE("product","slug"),
	CONSTRAINT "shops_product_external_id_uniq" UNIQUE("product","external_id"),
	CONSTRAINT "shops_status_chk" CHECK ("shops"."status" in ('provisioning','pending','trial','active','suspended','archived')),
	CONSTRAINT "shops_sync_state_chk" CHECK ("shops"."sync_state" in ('ok','pending','error'))
);
--> statement-breakpoint
ALTER TABLE "admin_recovery_codes" ADD CONSTRAINT "admin_recovery_codes_admin_id_admin_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_admin_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_admin_id_admin_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_admin_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_by_admin_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at" desc);--> statement-breakpoint
CREATE INDEX "audit_logs_shop_idx" ON "audit_logs" USING btree ("shop_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_reference_uniq" ON "payments" USING btree ("method","reference") WHERE "payments"."voided_at" is null;--> statement-breakpoint
CREATE INDEX "payments_shop_created_idx" ON "payments" USING btree ("shop_id","created_at" desc);--> statement-breakpoint
CREATE INDEX "shops_status_idx" ON "shops" USING btree ("status");
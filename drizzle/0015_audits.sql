CREATE TABLE `audit_items` (
	`audit_id` integer NOT NULL,
	`position` integer NOT NULL,
	`type` text NOT NULL,
	`is_credit` integer NOT NULL,
	`label` text NOT NULL,
	`detail` text,
	`amount_cents` integer NOT NULL,
	PRIMARY KEY(`audit_id`, `position`),
	FOREIGN KEY (`audit_id`) REFERENCES `audits`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "audit_items_position_check" CHECK(typeof("audit_items"."position") = 'integer'),
	CONSTRAINT "audit_items_type_check" CHECK("audit_items"."type" in ('balance', 'pending')),
	CONSTRAINT "audit_items_credit_check" CHECK("audit_items"."is_credit" in (0, 1)),
	CONSTRAINT "audit_items_amount_check" CHECK(typeof("audit_items"."amount_cents") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `audits` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`start_cents` integer,
	`added_cents` integer NOT NULL,
	`new_start_cents` integer,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "audits_date_check" CHECK("audits"."date" is date("audits"."date")),
	CONSTRAINT "audits_start_check" CHECK("audits"."start_cents" is null or typeof("audits"."start_cents") = 'integer'),
	CONSTRAINT "audits_added_check" CHECK(typeof("audits"."added_cents") = 'integer'),
	CONSTRAINT "audits_new_start_check" CHECK("audits"."new_start_cents" is null or typeof("audits"."new_start_cents") = 'integer')
);

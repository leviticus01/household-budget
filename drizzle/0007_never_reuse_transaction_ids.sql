PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`description` text NOT NULL,
	`category_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`to_account_id` integer,
	`notes` text,
	`reimbursed` integer DEFAULT false NOT NULL,
	`created_by` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`external_id` text,
	`source` text DEFAULT 'manual' NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "transactions_date_check" CHECK("__new_transactions"."date" is date("__new_transactions"."date")),
	CONSTRAINT "transactions_amount_check" CHECK(typeof("__new_transactions"."amount_cents") = 'integer'),
	CONSTRAINT "transactions_transfer_check" CHECK("__new_transactions"."to_account_id" is null or ("__new_transactions"."to_account_id" <> "__new_transactions"."account_id" and "__new_transactions"."amount_cents" > 0)),
	CONSTRAINT "transactions_reimbursed_check" CHECK("__new_transactions"."reimbursed" in (0, 1)),
	CONSTRAINT "transactions_source_check" CHECK("__new_transactions"."source" in ('manual', 'csv', 'sync'))
);
--> statement-breakpoint
INSERT INTO `__new_transactions`("id", "date", "amount_cents", "description", "category_id", "account_id", "to_account_id", "notes", "reimbursed", "created_by", "created_at", "updated_at", "external_id", "source") SELECT "id", "date", "amount_cents", "description", "category_id", "account_id", "to_account_id", "notes", "reimbursed", "created_by", "created_at", "updated_at", "external_id", "source" FROM `transactions`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
ALTER TABLE `__new_transactions` RENAME TO `transactions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `transactions_date_idx` ON `transactions` (`date`);--> statement-breakpoint
CREATE INDEX `transactions_category_date_idx` ON `transactions` (`category_id`,`date`);--> statement-breakpoint
CREATE INDEX `transactions_account_date_idx` ON `transactions` (`account_id`,`date`);--> statement-breakpoint
CREATE INDEX `transactions_to_account_date_idx` ON `transactions` (`to_account_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_account_external_id_unique` ON `transactions` (`account_id`,`external_id`) WHERE "transactions"."external_id" is not null;
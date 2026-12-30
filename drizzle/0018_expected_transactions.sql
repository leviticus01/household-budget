CREATE TABLE `expected_outcomes` (
	`expected_id` integer NOT NULL,
	`date` text NOT NULL,
	`transaction_id` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`expected_id`, `date`),
	FOREIGN KEY (`expected_id`) REFERENCES `expected_transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "expected_outcomes_date_check" CHECK("expected_outcomes"."date" is date("expected_outcomes"."date"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `expected_outcomes_transaction_id_unique` ON `expected_outcomes` (`transaction_id`);--> statement-breakpoint
CREATE TABLE `expected_transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`description` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`category_id` integer NOT NULL,
	`account_id` integer NOT NULL,
	`to_account_id` integer,
	`frequency` text NOT NULL,
	`first_date` text NOT NULL,
	`second_day` integer,
	`end_date` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "expected_transactions_amount_check" CHECK(typeof("expected_transactions"."amount_cents") = 'integer' and "expected_transactions"."amount_cents" > 0),
	CONSTRAINT "expected_transactions_first_date_check" CHECK("expected_transactions"."first_date" is date("expected_transactions"."first_date")),
	CONSTRAINT "expected_transactions_end_date_check" CHECK("expected_transactions"."end_date" is date("expected_transactions"."end_date")),
	CONSTRAINT "expected_transactions_second_day_check" CHECK(("expected_transactions"."frequency" = 'twice_monthly') = ("expected_transactions"."second_day" is not null) and ("expected_transactions"."second_day" is null or (typeof("expected_transactions"."second_day") = 'integer' and "expected_transactions"."second_day" between 1 and 31))),
	CONSTRAINT "expected_transactions_accounts_check" CHECK("expected_transactions"."to_account_id" is null or "expected_transactions"."to_account_id" <> "expected_transactions"."account_id")
);
--> statement-breakpoint
CREATE INDEX `expected_transactions_category_id_idx` ON `expected_transactions` (`category_id`);--> statement-breakpoint
CREATE INDEX `expected_transactions_account_id_idx` ON `expected_transactions` (`account_id`);--> statement-breakpoint
CREATE INDEX `expected_transactions_to_account_id_idx` ON `expected_transactions` (`to_account_id`);--> statement-breakpoint
ALTER TABLE `user_preferences` ADD `show_expected` integer DEFAULT false NOT NULL CONSTRAINT "user_preferences_expected_check" CHECK("show_expected" in (0, 1));
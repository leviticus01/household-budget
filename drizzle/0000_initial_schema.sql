CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`provider` text,
	`type` text NOT NULL,
	`owner_label` text,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "accounts_type_check" CHECK("accounts"."type" in ('checking', 'savings', 'credit')),
	CONSTRAINT "accounts_active_check" CHECK("accounts"."active" in (0, 1))
);
--> statement-breakpoint
CREATE TABLE `budget_overrides` (
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`category_id` integer NOT NULL,
	`amount_cents` integer NOT NULL,
	PRIMARY KEY(`year`, `month`, `category_id`),
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_overrides_year_check" CHECK(typeof("budget_overrides"."year") = 'integer' and "budget_overrides"."year" between 2000 and 9999),
	CONSTRAINT "budget_overrides_month_check" CHECK(typeof("budget_overrides"."month") = 'integer' and "budget_overrides"."month" between 1 and 12),
	CONSTRAINT "budget_overrides_amount_check" CHECK(typeof("budget_overrides"."amount_cents") = 'integer' and "budget_overrides"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE INDEX `budget_overrides_category_id_idx` ON `budget_overrides` (`category_id`);--> statement-breakpoint
CREATE TABLE `budgets` (
	`id` integer PRIMARY KEY NOT NULL,
	`year` integer NOT NULL,
	`category_id` integer NOT NULL,
	`rule` text NOT NULL,
	`amount_cents` integer,
	`percent_bp` integer,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budgets_year_check" CHECK(typeof("budgets"."year") = 'integer' and "budgets"."year" between 2000 and 9999),
	CONSTRAINT "budgets_rule_check" CHECK(("budgets"."rule" = 'fixed' and "budgets"."percent_bp" is null and typeof("budgets"."amount_cents") = 'integer' and "budgets"."amount_cents" >= 0) or ("budgets"."rule" = 'percent_of_income' and "budgets"."amount_cents" is null and typeof("budgets"."percent_bp") = 'integer' and "budgets"."percent_bp" between 0 and 10000))
);
--> statement-breakpoint
CREATE INDEX `budgets_category_id_idx` ON `budgets` (`category_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `budgets_year_category_unique` ON `budgets` (`year`,`category_id`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`counts_toward_totals` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	CONSTRAINT "categories_kind_check" CHECK("categories"."kind" in ('expense', 'income', 'transfer')),
	CONSTRAINT "categories_active_check" CHECK("categories"."active" in (0, 1)),
	CONSTRAINT "categories_counts_check" CHECK("categories"."counts_toward_totals" in (0, 1)),
	CONSTRAINT "categories_transfer_never_counts_check" CHECK("categories"."kind" <> 'transfer' or "categories"."counts_toward_totals" = 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_kind_name_unique` ON `categories` (`kind`,`name`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `starting_balances` (
	`account_id` integer NOT NULL,
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`balance_cents` integer NOT NULL,
	`note` text,
	`updated_by` integer NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`account_id`, `year`, `month`),
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "starting_balances_year_check" CHECK(typeof("starting_balances"."year") = 'integer' and "starting_balances"."year" between 2000 and 9999),
	CONSTRAINT "starting_balances_month_check" CHECK(typeof("starting_balances"."month") = 'integer' and "starting_balances"."month" between 1 and 12),
	CONSTRAINT "starting_balances_balance_check" CHECK(typeof("starting_balances"."balance_cents") = 'integer')
);
--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` integer PRIMARY KEY NOT NULL,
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
	CONSTRAINT "transactions_date_check" CHECK("transactions"."date" is date("transactions"."date")),
	CONSTRAINT "transactions_amount_check" CHECK(typeof("transactions"."amount_cents") = 'integer'),
	CONSTRAINT "transactions_transfer_check" CHECK("transactions"."to_account_id" is null or ("transactions"."to_account_id" <> "transactions"."account_id" and "transactions"."amount_cents" > 0)),
	CONSTRAINT "transactions_reimbursed_check" CHECK("transactions"."reimbursed" in (0, 1)),
	CONSTRAINT "transactions_source_check" CHECK("transactions"."source" in ('manual', 'csv', 'sync'))
);
--> statement-breakpoint
CREATE INDEX `transactions_date_idx` ON `transactions` (`date`);--> statement-breakpoint
CREATE INDEX `transactions_category_date_idx` ON `transactions` (`category_id`,`date`);--> statement-breakpoint
CREATE INDEX `transactions_account_date_idx` ON `transactions` (`account_id`,`date`);--> statement-breakpoint
CREATE INDEX `transactions_to_account_date_idx` ON `transactions` (`to_account_id`,`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_account_external_id_unique` ON `transactions` (`account_id`,`external_id`) WHERE "transactions"."external_id" is not null;--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`display_name` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);
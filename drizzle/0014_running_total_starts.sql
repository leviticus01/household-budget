CREATE TABLE `running_total_starts` (
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`balance_cents` integer NOT NULL,
	`updated_by` integer NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`year`, `month`),
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "running_total_starts_year_check" CHECK(typeof("running_total_starts"."year") = 'integer' and "running_total_starts"."year" between 2000 and 9999),
	CONSTRAINT "running_total_starts_month_check" CHECK(typeof("running_total_starts"."month") = 'integer' and "running_total_starts"."month" between 1 and 12),
	CONSTRAINT "running_total_starts_balance_check" CHECK(typeof("running_total_starts"."balance_cents") = 'integer')
);

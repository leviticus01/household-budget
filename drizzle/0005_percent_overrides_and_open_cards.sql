-- Edited by hand: the generated copies read the new columns from the old tables, which lack them.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_budget_overrides` (
	`year` integer NOT NULL,
	`month` integer NOT NULL,
	`category_id` integer NOT NULL,
	`amount_cents` integer,
	`percent_bp` integer,
	PRIMARY KEY(`year`, `month`, `category_id`),
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "budget_overrides_year_check" CHECK(typeof("__new_budget_overrides"."year") = 'integer' and "__new_budget_overrides"."year" between 2000 and 9999),
	CONSTRAINT "budget_overrides_month_check" CHECK(typeof("__new_budget_overrides"."month") = 'integer' and "__new_budget_overrides"."month" between 1 and 12),
	CONSTRAINT "budget_overrides_plan_check" CHECK(("__new_budget_overrides"."percent_bp" is null and typeof("__new_budget_overrides"."amount_cents") = 'integer' and "__new_budget_overrides"."amount_cents" >= 0) or ("__new_budget_overrides"."amount_cents" is null and typeof("__new_budget_overrides"."percent_bp") = 'integer' and "__new_budget_overrides"."percent_bp" between 0 and 10000))
);
--> statement-breakpoint
INSERT INTO `__new_budget_overrides`("year", "month", "category_id", "amount_cents") SELECT "year", "month", "category_id", "amount_cents" FROM `budget_overrides`;--> statement-breakpoint
DROP TABLE `budget_overrides`;--> statement-breakpoint
ALTER TABLE `__new_budget_overrides` RENAME TO `budget_overrides`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `budget_overrides_category_id_idx` ON `budget_overrides` (`category_id`);--> statement-breakpoint
CREATE TABLE `__new_page_sections` (
	`user_id` integer NOT NULL,
	`section` text NOT NULL,
	`position` integer NOT NULL,
	`starts_open` integer DEFAULT true NOT NULL,
	PRIMARY KEY(`user_id`, `section`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "page_sections_position_check" CHECK(typeof("__new_page_sections"."position") = 'integer'),
	CONSTRAINT "page_sections_starts_open_check" CHECK("__new_page_sections"."starts_open" in (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_page_sections`("user_id", "section", "position") SELECT "user_id", "section", "position" FROM `page_sections`;--> statement-breakpoint
DROP TABLE `page_sections`;--> statement-breakpoint
ALTER TABLE `__new_page_sections` RENAME TO `page_sections`;
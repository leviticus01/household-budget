PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`provider` text,
	`type` text NOT NULL,
	`owner_label` text,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "accounts_type_check" CHECK("__new_accounts"."type" in ('checking', 'savings', 'credit', 'external')),
	CONSTRAINT "accounts_active_check" CHECK("__new_accounts"."active" in (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_accounts`("id", "name", "provider", "type", "owner_label", "active", "sort_order") SELECT "id", "name", "provider", "type", "owner_label", "active", "sort_order" FROM `accounts`;--> statement-breakpoint
DROP TABLE `accounts`;--> statement-breakpoint
ALTER TABLE `__new_accounts` RENAME TO `accounts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`counts_toward_totals` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	CONSTRAINT "categories_kind_check" CHECK("__new_categories"."kind" in ('expense', 'income', 'transfer', 'card_payment', 'saving')),
	CONSTRAINT "categories_active_check" CHECK("__new_categories"."active" in (0, 1)),
	CONSTRAINT "categories_counts_check" CHECK("__new_categories"."counts_toward_totals" in (0, 1)),
	CONSTRAINT "categories_transfer_never_counts_check" CHECK("__new_categories"."kind" not in ('transfer', 'card_payment') or "__new_categories"."counts_toward_totals" = 0)
);
--> statement-breakpoint
INSERT INTO `__new_categories`("id", "name", "kind", "counts_toward_totals", "sort_order", "active") SELECT "id", "name", "kind", "counts_toward_totals", "sort_order", "active" FROM `categories`;--> statement-breakpoint
DROP TABLE `categories`;--> statement-breakpoint
ALTER TABLE `__new_categories` RENAME TO `categories`;--> statement-breakpoint
CREATE UNIQUE INDEX `categories_kind_name_unique` ON `categories` (`kind`,`name`);
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_user_preferences` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`theme` text NOT NULL,
	`home_screen` text NOT NULL,
	`show_advanced_stats` integer NOT NULL,
	`count_reimbursable` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "user_preferences_stats_check" CHECK("__new_user_preferences"."show_advanced_stats" in (0, 1)),
	CONSTRAINT "user_preferences_reimbursable_check" CHECK("__new_user_preferences"."count_reimbursable" in (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_user_preferences`("user_id", "theme", "home_screen", "show_advanced_stats") SELECT "user_id", "theme", "home_screen", "show_advanced_stats" FROM `user_preferences`;--> statement-breakpoint
DROP TABLE `user_preferences`;--> statement-breakpoint
ALTER TABLE `__new_user_preferences` RENAME TO `user_preferences`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
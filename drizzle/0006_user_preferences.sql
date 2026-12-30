CREATE TABLE `user_preferences` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`theme` text NOT NULL,
	`home_screen` text NOT NULL,
	`show_advanced_stats` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "user_preferences_stats_check" CHECK("user_preferences"."show_advanced_stats" in (0, 1))
);

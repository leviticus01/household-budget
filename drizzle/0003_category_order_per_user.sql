CREATE TABLE `category_positions` (
	`user_id` integer NOT NULL,
	`category_id` integer NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`user_id`, `category_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "category_positions_position_check" CHECK(typeof("category_positions"."position") = 'integer')
);
--> statement-breakpoint
CREATE INDEX `category_positions_category_id_idx` ON `category_positions` (`category_id`);
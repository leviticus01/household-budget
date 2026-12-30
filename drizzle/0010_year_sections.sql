CREATE TABLE `year_sections` (
	`user_id` integer NOT NULL,
	`section` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`user_id`, `section`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "year_sections_position_check" CHECK(typeof("year_sections"."position") = 'integer')
);

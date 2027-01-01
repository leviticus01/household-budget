ALTER TABLE `user_preferences` ADD `show_charts` integer DEFAULT true NOT NULL CONSTRAINT "user_preferences_charts_check" CHECK("show_charts" in (0, 1));--> statement-breakpoint
ALTER TABLE `user_preferences` ADD `show_rearrange` integer DEFAULT true NOT NULL CONSTRAINT "user_preferences_rearrange_check" CHECK("show_rearrange" in (0, 1));--> statement-breakpoint
ALTER TABLE `user_preferences` ADD `show_reimbursable_switch` integer DEFAULT true NOT NULL CONSTRAINT "user_preferences_reimbursable_switch_check" CHECK("show_reimbursable_switch" in (0, 1));--> statement-breakpoint
ALTER TABLE `user_preferences` ADD `show_added_by` integer DEFAULT true NOT NULL CONSTRAINT "user_preferences_added_by_check" CHECK("show_added_by" in (0, 1));--> statement-breakpoint
-- Keeps hidden what advanced mode hid
UPDATE `user_preferences` SET `show_charts` = `show_advanced_stats`, `show_rearrange` = `show_advanced_stats`, `show_reimbursable_switch` = `show_advanced_stats`;
ALTER TABLE `lab_account_projects` ADD `queued_at` integer;--> statement-breakpoint
ALTER TABLE `lab_account_projects` ADD `printed_at` integer;--> statement-breakpoint
ALTER TABLE `lab_account_projects` ADD `printed_by` text REFERENCES users(id);--> statement-breakpoint
CREATE INDEX `lab_account_projects_queue` ON `lab_account_projects` (`class_id`,`queued_at`,`owner_id`,`id`);

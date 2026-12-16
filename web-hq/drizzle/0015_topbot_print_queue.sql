ALTER TABLE `topbot_designs` ADD `queued_at` integer;--> statement-breakpoint
ALTER TABLE `topbot_designs` ADD `printed_at` integer;--> statement-breakpoint
ALTER TABLE `topbot_designs` ADD `printed_by` text;--> statement-breakpoint
CREATE INDEX `topbot_designs_by_class_queue` ON `topbot_designs` (`class_id`,`queued_at`,`owner_id`,`id`);

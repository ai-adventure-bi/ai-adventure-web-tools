CREATE TABLE `topbot_designs` (
	`id` text NOT NULL,
	`owner_id` text NOT NULL,
	`class_id` text NOT NULL,
	`title` text NOT NULL,
	`filament` text NOT NULL,
	`recipe` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`owner_id`, `id`),
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `topbot_designs_by_owner_class` ON `topbot_designs` (`owner_id`,`class_id`,`created`,`id`);

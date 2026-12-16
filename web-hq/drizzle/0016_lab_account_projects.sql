CREATE TABLE `lab_account_projects` (
	`owner_id` text NOT NULL,
	`id` text NOT NULL,
	`class_id` text NOT NULL,
	`title` text NOT NULL,
	`packed` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`owner_id`, `id`),
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lab_account_projects_listing` ON `lab_account_projects` (`owner_id`,`class_id`,`created`,`id`);

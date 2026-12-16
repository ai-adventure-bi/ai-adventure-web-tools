CREATE TABLE `lab_image_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`class_id` text NOT NULL,
	`title` text NOT NULL,
	`mime` text NOT NULL,
	`data_url` text NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL,
	`reviewed_at` integer,
	`reviewed_by` text,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `lab_image_reviews_by_class` ON `lab_image_reviews` (`class_id`,`created`,`id`);--> statement-breakpoint
CREATE INDEX `lab_image_reviews_by_owner` ON `lab_image_reviews` (`owner_id`,`class_id`,`created`,`id`);

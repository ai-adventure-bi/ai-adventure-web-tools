CREATE TABLE `lab_generation_credits` (
	`owner_id` text NOT NULL,
	`class_id` text NOT NULL,
	`remaining` integer NOT NULL,
	`last_claim` text,
	`updated_by` text,
	`updated_at` integer,
	PRIMARY KEY(`owner_id`, `class_id`),
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `lab_generation_jobs` (
	`image_id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`class_id` text NOT NULL,
	`claim` text NOT NULL,
	`state` text NOT NULL,
	`created` integer NOT NULL,
	`task_id` text,
	`released_at` integer,
	`released_by` text,
	FOREIGN KEY (`image_id`) REFERENCES `lab_image_reviews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`released_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);

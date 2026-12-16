CREATE TABLE `studio_policy_history` (
	`scope` text NOT NULL,
	`class_id` text,
	`revision` integer NOT NULL,
	`actor_id` text NOT NULL,
	`created` integer NOT NULL,
	`settings` text NOT NULL,
	PRIMARY KEY(`scope`, `revision`),
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE no action
);

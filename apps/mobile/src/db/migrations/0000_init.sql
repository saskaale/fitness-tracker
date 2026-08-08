CREATE TABLE `meals` (
	`id` text PRIMARY KEY NOT NULL,
	`logged_at` integer NOT NULL,
	`name` text,
	`meal_type` text,
	`source` text NOT NULL,
	`image_uri` text,
	`raw_input` text,
	`notes` text,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `meal_items` (
	`id` text PRIMARY KEY NOT NULL,
	`meal_id` text NOT NULL,
	`name` text NOT NULL,
	`quantity` real,
	`unit` text,
	`grams` real,
	`calories` real,
	`protein_g` real,
	`carbs_g` real,
	`fat_g` real,
	`fiber_g` real,
	`sugar_g` real,
	`sodium_mg` real,
	`confidence` real,
	`source_db` text,
	`source_ref` text,
	`was_edited` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `analysis_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`meal_id` text,
	`provider` text,
	`model` text,
	`prompt_version` text,
	`latency_ms` integer,
	`cost_usd` real,
	`raw_response` text,
	`error` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `corrections` (
	`id` text PRIMARY KEY NOT NULL,
	`meal_item_id` text,
	`field` text,
	`ai_value` text,
	`user_value` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `user_profile` (
	`id` text PRIMARY KEY NOT NULL,
	`height_cm` real,
	`weight_kg` real,
	`birth_year` integer,
	`sex` text,
	`activity_level` text,
	`goal` text,
	`target_calories` integer,
	`target_protein_g` integer,
	`target_carbs_g` integer,
	`target_fat_g` integer,
	`units` text DEFAULT 'metric' NOT NULL,
	`dietary_prefs` text,
	`onboarding_complete` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL,
	`meal_id` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`status` text NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meals_logged_at_idx` ON `meals` (`logged_at`);
--> statement-breakpoint
CREATE INDEX `meal_items_meal_id_idx` ON `meal_items` (`meal_id`);
--> statement-breakpoint
CREATE INDEX `jobs_status_next_idx` ON `jobs` (`status`,`next_attempt_at`);

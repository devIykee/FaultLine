CREATE TABLE "burst_markets" (
	"burst_id" uuid NOT NULL,
	"token_address" text NOT NULL,
	"pool_address" text NOT NULL,
	"dex" text,
	"role" text NOT NULL,
	"is_bonding_curve" boolean DEFAULT false NOT NULL,
	"symbol" text,
	"name" text,
	"price_at_detection" double precision,
	"added_at" timestamp with time zone NOT NULL,
	CONSTRAINT "burst_markets_burst_id_pool_address_pk" PRIMARY KEY("burst_id","pool_address")
);
--> statement-breakpoint
CREATE TABLE "burst_outcomes" (
	"burst_id" uuid NOT NULL,
	"horizon" text NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"original_graduated" boolean,
	"original_price_usd" double precision,
	"original_reserve_usd" double precision,
	"original_volume_h24" double precision,
	"theme_trended" boolean,
	"base_rate" double precision,
	"base_rate_n" integer,
	CONSTRAINT "burst_outcomes_burst_id_horizon_pk" PRIMARY KEY("burst_id","horizon")
);
--> statement-breakpoint
CREATE TABLE "bursts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"theme_id" text NOT NULL,
	"label" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"detected_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"status" text NOT NULL,
	"magnitude" double precision NOT NULL,
	"token_count" integer NOT NULL,
	"distinct_creators" integer NOT NULL,
	"creators_known" integer NOT NULL,
	"original_address" text NOT NULL,
	"gt_trending_at" timestamp with time zone,
	"cg_trending_at" timestamp with time zone,
	"news_at" timestamp with time zone,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"receipt_id" text
);
--> statement-breakpoint
CREATE TABLE "credit_usage" (
	"day" date PRIMARY KEY NOT NULL,
	"rest_calls" integer DEFAULT 0 NOT NULL,
	"ws_messages" integer DEFAULT 0 NOT NULL,
	"estimated_credits" double precision DEFAULT 0 NOT NULL,
	"key_snapshot" jsonb
);
--> statement-breakpoint
CREATE TABLE "feed_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"ref_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "heartbeats" (
	"worker" text PRIMARY KEY NOT NULL,
	"beat_at" timestamp with time zone NOT NULL,
	"status" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kv" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "launch_bins" (
	"bin_start" timestamp with time zone PRIMARY KEY NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"launchpad_new" integer DEFAULT 0 NOT NULL,
	"dex_new" integer DEFAULT 0 NOT NULL,
	"graduated" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "launches" (
	"token_address" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"name" text,
	"symbol" text,
	"pool_address" text,
	"created_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"theme_id" text,
	"graduated_at" timestamp with time zone,
	"graduated_pool" text,
	"developer_address" text,
	"dev_holding_pct" double precision,
	"is_honeypot" text,
	"mint_authority" text,
	"freeze_authority" text,
	"gt_score" double precision,
	"holders_count" integer,
	"top10_pct" double precision,
	"dex" text,
	"info_fetched_at" timestamp with time zone,
	"names_fetched_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "market_universe" (
	"coin_id" text NOT NULL,
	"exchange_id" text NOT NULL,
	"exchange_name" text NOT NULL,
	"fiat" text NOT NULL,
	"volume_usd_24h" double precision NOT NULL,
	"trade_url" text,
	"discovered_at" timestamp with time zone NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "market_universe_coin_id_exchange_id_fiat_pk" PRIMARY KEY("coin_id","exchange_id","fiat")
);
--> statement-breakpoint
CREATE TABLE "pool_snapshots" (
	"pool_address" text NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"price_usd" double precision,
	"reserve_usd" double precision,
	"fdv_usd" double precision,
	"price_change" jsonb,
	"transactions" jsonb,
	"volume_usd" jsonb,
	"launchpad" jsonb,
	CONSTRAINT "pool_snapshots_pool_address_taken_at_pk" PRIMARY KEY("pool_address","taken_at")
);
--> statement-breakpoint
CREATE TABLE "premium_snapshots" (
	"taken_at" timestamp with time zone NOT NULL,
	"coin_id" text NOT NULL,
	"fiat" text NOT NULL,
	"global_usd" double precision NOT NULL,
	"local_usd" double precision NOT NULL,
	"raw_premium" double precision NOT NULL,
	"best_exchange_id" text,
	"best_raw_premium" double precision,
	"net_on_1000" double precision,
	"costs" jsonb,
	"fx_ref" double precision,
	"venues" integer NOT NULL,
	"volume_usd" double precision NOT NULL,
	"depth_usd" double precision,
	CONSTRAINT "premium_snapshots_taken_at_coin_id_fiat_pk" PRIMARY KEY("taken_at","coin_id","fiat")
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"ref_id" text NOT NULL,
	"memo" text NOT NULL,
	"hash" text NOT NULL,
	"cluster" text NOT NULL,
	"signature" text,
	"slot" bigint,
	"status" text NOT NULL,
	"error" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rift_watch" (
	"coin_id" text NOT NULL,
	"fiat" text NOT NULL,
	"state" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "rift_watch_coin_id_fiat_pk" PRIMARY KEY("coin_id","fiat")
);
--> statement-breakpoint
CREATE TABLE "rifts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"coin_id" text NOT NULL,
	"fiat" text NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"open_raw_premium" double precision,
	"open_net" double precision,
	"peak_net" double precision NOT NULL,
	"mean_net" double precision NOT NULL,
	"snapshots" integer NOT NULL,
	"persistent" boolean DEFAULT false NOT NULL,
	"state" jsonb NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"receipt_id" text
);
--> statement-breakpoint
CREATE TABLE "themes" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"key_words" text[] NOT NULL,
	"joined_key" text NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"member_count" integer DEFAULT 0 NOT NULL,
	"representatives" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticker_snapshots" (
	"taken_at" timestamp with time zone NOT NULL,
	"coin_id" text NOT NULL,
	"exchange_id" text NOT NULL,
	"fiat" text NOT NULL,
	"last" double precision NOT NULL,
	"last_usd" double precision NOT NULL,
	"converted_last_usd" double precision,
	"volume_usd" double precision NOT NULL,
	"spread_pct" double precision,
	"depth_up_usd" double precision,
	"depth_down_usd" double precision,
	"is_stale" boolean NOT NULL,
	"is_anomaly" boolean NOT NULL,
	"last_traded_at" timestamp with time zone,
	CONSTRAINT "ticker_snapshots_taken_at_coin_id_exchange_id_fiat_pk" PRIMARY KEY("taken_at","coin_id","exchange_id","fiat")
);
--> statement-breakpoint
CREATE TABLE "trending_seen" (
	"source" text NOT NULL,
	"key" text NOT NULL,
	"name" text,
	"symbol" text,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trending_seen_source_key_pk" PRIMARY KEY("source","key")
);
--> statement-breakpoint
CREATE INDEX "burst_markets_pool_idx" ON "burst_markets" USING btree ("pool_address");--> statement-breakpoint
CREATE INDEX "bursts_detected_idx" ON "bursts" USING btree ("detected_at");--> statement-breakpoint
CREATE INDEX "bursts_theme_idx" ON "bursts" USING btree ("theme_id");--> statement-breakpoint
CREATE INDEX "feed_created_idx" ON "feed_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "launches_created_idx" ON "launches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "launches_theme_idx" ON "launches" USING btree ("theme_id","created_at");--> statement-breakpoint
CREATE INDEX "launches_noname_idx" ON "launches" USING btree ("names_fetched_at");--> statement-breakpoint
CREATE INDEX "premium_lookup_idx" ON "premium_snapshots" USING btree ("coin_id","fiat","taken_at");--> statement-breakpoint
CREATE INDEX "receipts_status_idx" ON "receipts" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "receipts_ref_idx" ON "receipts" USING btree ("ref_id");--> statement-breakpoint
CREATE INDEX "rifts_lookup_idx" ON "rifts" USING btree ("coin_id","fiat","opened_at");--> statement-breakpoint
CREATE INDEX "themes_last_seen_idx" ON "themes" USING btree ("last_seen_at");--> statement-breakpoint
CREATE INDEX "ticker_snap_lookup_idx" ON "ticker_snapshots" USING btree ("coin_id","fiat","exchange_id","taken_at");
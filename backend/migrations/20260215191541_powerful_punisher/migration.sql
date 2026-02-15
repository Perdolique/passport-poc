ALTER TABLE "access_tokens" DROP CONSTRAINT "access_tokens_client_id_oauth_clients_id_fkey";--> statement-breakpoint
ALTER TABLE "authorization_codes" DROP CONSTRAINT "authorization_codes_client_id_oauth_clients_id_fkey";--> statement-breakpoint
ALTER TABLE "refresh_tokens" DROP CONSTRAINT "refresh_tokens_client_id_oauth_clients_id_fkey";--> statement-breakpoint
ALTER TABLE "oauth_clients" ADD COLUMN "client_id" text;--> statement-breakpoint
UPDATE "oauth_clients" SET "client_id" = "id";--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "client_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_clients" DROP CONSTRAINT "oauth_clients_pkey";--> statement-breakpoint
ALTER TABLE "oauth_clients" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "oauth_clients" ADD COLUMN "id" uuid DEFAULT uuidv7() NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_clients" ADD CONSTRAINT "oauth_clients_pkey" PRIMARY KEY ("id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauth_clients_client_id_idx" ON "oauth_clients" ("client_id");--> statement-breakpoint
ALTER TABLE "access_tokens" ADD CONSTRAINT "access_tokens_client_id_oauth_clients_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "authorization_codes" ADD CONSTRAINT "authorization_codes_client_id_oauth_clients_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_client_id_oauth_clients_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "oauth_clients"("client_id") ON DELETE CASCADE;

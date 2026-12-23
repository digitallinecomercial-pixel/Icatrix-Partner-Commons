import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

// Contracts from migrations 0004, 0008 and 0009. This does not install them:
// missing functions still return the database error until migrations are applied.
type PendingDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Functions"> & {
    Functions: Database["public"]["Functions"] & {
      get_training_quiz: { Args: { p_training_id: string }; Returns: Json };
      record_partner_stripe_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json };
        Returns: Json;
      };
      process_icatrix_billing_event: {
        Args: { p_event_id: string; p_event_type: string; p_payload: Json };
        Returns: Json;
      };
    };
  };
};

export function withPendingMigrationRpc(client: SupabaseClient<Database>) {
  return client as unknown as SupabaseClient<PendingDatabase>;
}
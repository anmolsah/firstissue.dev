import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

// One instance per request. Cache hits and supporters never reserve a slot.
export class AIUsage {
  private pending?: { client: SupabaseClient; args: Record<string, string> };

  async reserve(client: SupabaseClient, userId: string, feature: "chat" | "kit" | "match", limit: number) {
    const args = { p_user_id: userId, p_feature: feature, p_request_id: crypto.randomUUID() };
    this.pending = { client, args };
    const { data, error } = await client.rpc("reserve_ai_usage", { ...args, p_limit: limit });
    if (error || typeof data?.allowed !== "boolean") throw new Error("Cannot check AI usage. Please retry.");
    if (!data.allowed) this.pending = undefined;
    if (data.busy) throw new Error("Another request is in progress. Please retry shortly.");
    return data;
  }

  async finish(success: boolean, quota?: { used?: number; limit?: number; remaining?: number }) {
    if (!this.pending) return;
    const { client, args } = this.pending;
    this.pending = undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const { error, data } = await client.rpc("finish_ai_usage", { ...args, p_success: success });
        if (error) continue;
        if (success && quota?.limit && Number.isInteger(data)) {
          quota.used = data;
          quota.remaining = Math.max(0, quota.limit - data);
        }
        return;
      } catch {
        // A transport failure can happen after commit. Retry the same ID.
      }
    }
    // An abandoned slot expires automatically. Don't discard a usable answer.
    console.error("AI usage settlement unavailable", args.p_feature, args.p_request_id);
  }
}

// Supabase Edge Function: Dodo Payments Webhook Handler
// Deploy: supabase functions deploy dodo-webhook
// Set webhook URL in Dodo dashboard to: https://<your-project>.supabase.co/functions/v1/dodo-webhook

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createAdminClient } from "../_shared/supabaseClient.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { verifyStandardWebhook } from "../_shared/verifyWebhook.ts";

serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const rawBody = await req.text();

    // ── Verify the webhook signature BEFORE trusting any of the payload ──
    // This endpoint grants paid entitlements based on the body, so an
    // unsigned/forged request must never be processed.
    const webhookSecret = Deno.env.get("DODO_WEBHOOK_SECRET");
    if (!webhookSecret) {
      // Fail closed: refuse to process if the verification secret is missing.
      console.error("DODO_WEBHOOK_SECRET is not configured — rejecting webhook.");
      return new Response(
        JSON.stringify({ error: "Webhook secret not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const verification = await verifyStandardWebhook(webhookSecret, req.headers, rawBody);
    if (!verification.valid) {
      console.error("⛔ Webhook signature verification failed:", verification.reason);
      return new Response(
        JSON.stringify({ error: "Invalid webhook signature" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    console.log("✅ Webhook signature verified");

    const payload = JSON.parse(rawBody);

    // Initialize Supabase admin client (via shared pooling-optimized factory)
    const supabase = createAdminClient();

    // Dodo Payments uses "type" as the event field name
    const event = payload.type || payload.event || payload.event_type || "";
    const data = payload.data || payload;

    // ── Extract fields from Dodo's actual payload structure ──
    // Dodo nests customer info inside data.customer object:
    //   data.customer.customer_id, data.customer.email, data.customer.name
    // Subscription ID is at data.subscription_id
    // Metadata is at data.metadata (top-level in data)
    const metadata = data.metadata || data.customer?.metadata || payload.metadata || {};
    const userId = metadata.user_id || metadata.userId;
    const customerEmail = data.customer?.email || data.email || data.customer_email || payload.customer?.email;
    const customerId = data.customer?.customer_id || data.customer_id || data.customer?.id;
    const subscriptionId = data.subscription_id;


    // ── Classify the event type ──

    // Payment/subscription activation events
    const isPaymentSuccess = [
      "payment.succeeded",
      "payment_succeeded",
      "payment.completed",
      "payment_completed",
      "checkout.completed",
      "checkout_completed",
      "order.completed",
      "order_completed",
      "subscription.active",
      "subscription_active",
      "subscription.created",
      "subscription_created",
    ].includes(event.toLowerCase());

    // Subscription renewal events
    const isRenewal = [
      "subscription.renewed",
      "subscription_renewed",
    ].includes(event.toLowerCase());

    // Subscription updated events (can indicate cancellation scheduled)
    const isSubscriptionUpdated = [
      "subscription.updated",
      "subscription_updated",
    ].includes(event.toLowerCase());

    // Cancellation events — the subscription was cancelled (by the user, the
    // merchant, or Dodo). The user keeps access until the end of the period
    // they already paid for. NOTE: "expired" is deliberately NOT here — see
    // isExpiry below. Conflating the two caused expired subs to show as
    // "cancelled" while wrongly retaining access (stale future expires_at).
    const isCancellation = [
      "subscription.cancelled",
      "subscription_cancelled",
      "subscription.canceled",
      "subscription_canceled",
    ].includes(event.toLowerCase());

    // Expiry events — the subscription reached the end of its term and is over.
    // Access must end now (unlike a scheduled cancellation).
    const isExpiry = [
      "subscription.expired",
      "subscription_expired",
    ].includes(event.toLowerCase());

    // Renewal trouble: a renewal payment failed and Dodo put the sub on hold,
    // or the initial mandate could not be created. These are NOT terminal — we
    // record them for visibility but do not revoke access automatically (Dodo
    // retries; a terminal cancelled/expired event will follow if it gives up).
    const isOnHold = [
      "subscription.on_hold",
      "subscription_on_hold",
    ].includes(event.toLowerCase());
    const isFailed = [
      "subscription.failed",
      "subscription_failed",
    ].includes(event.toLowerCase());

    // Payment failure events
    const isPaymentFailed = [
      "payment.failed",
      "payment_failed",
      "payment.declined",
      "payment_declined",
    ].includes(event.toLowerCase());

    const status = String(data.status || "").toLowerCase();
    const scheduled = data.cancel_at_next_billing_date === true;
    let action: string;
    if (isExpiry || (isSubscriptionUpdated && status === "expired")) action = "expire";
    else if (isCancellation || (isSubscriptionUpdated && (scheduled || ["cancelled", "canceled"].includes(status)))) action = "cancel";
    else if (isPaymentSuccess) action = "activate";
    else if (isRenewal) action = "renew";
    else if (isSubscriptionUpdated) action = "update";
    else if (isOnHold || isFailed || isPaymentFailed) action = "record";
    else return Response.json({ received: true, ignored: true }, { headers: corsHeaders });

    const occurred = payload.timestamp
      ? new Date(payload.timestamp)
      : new Date(Number(req.headers.get("webhook-timestamp")) * 1000);
    let expiry = null;
    if (action === "expire") expiry = occurred.toISOString();
    if (action === "cancel") {
      const end = scheduled ? data.next_billing_date : data.cancelled_at || occurred;
      if (end) expiry = new Date(end).toISOString();
    }
    if (action === "activate" || action === "renew") expiry = computeExpiry(data, occurred);

    // Acknowledgement follows a single database transaction. A failed write
    // rolls the receipt back too, so the same signed delivery can be retried.
    const { data: result, error } = await supabase.rpc("apply_supporter_delivery", {
      p_event: {
        delivery: req.headers.get("webhook-id"), occurred: occurred.toISOString(),
        type: event, action, status: data.status, reason: data.cancel_reason,
        user: userId, email: customerEmail, customer: customerId, subscription: subscriptionId,
        amount: extractAmountCents(data), currency: extractCurrency(data), expiry,
      },
    });
    if (error || !result) throw new Error("Delivery not recorded");
    return Response.json({ received: true }, { headers: corsHeaders });
  } catch {
    console.error("Supporter delivery failed. Retry required.");
    return Response.json({ error: "Delivery could not be processed" }, { status: 503, headers: corsHeaders });
  }
});

// ── Payload extraction helpers ──
// Dodo's payloads vary slightly by event type, so read defensively and fall
// back to the historical defaults ($9 USD / 1 month) when a field is absent.

function addMonths(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

/**
 * Compute the local entitlement expiry.
 * Prefer the subscription's actual next billing date from the provider so a
 * paying user never loses access early. A small grace period absorbs any
 * delay in the renewal webhook arriving.
 */
function computeExpiry(data: any, occurred: Date): string {
  const GRACE_DAYS = 3;
  const candidate =
    data?.next_billing_date ||
    data?.current_period_end ||
    data?.subscription?.next_billing_date;

  let base: Date;
  if (candidate) {
    const parsed = new Date(candidate);
    base = isNaN(parsed.getTime()) ? addMonths(occurred, 1) : parsed;
  } else {
    base = addMonths(occurred, 1);
  }

  base.setDate(base.getDate() + GRACE_DAYS);
  return base.toISOString();
}

function extractAmountCents(data: any): number {
  const amount =
    data?.total_amount ??
    data?.amount ??
    data?.recurring_pre_tax_amount ??
    data?.payment?.total_amount;
  return typeof amount === "number" && amount > 0 ? amount : 900;
}

function extractCurrency(data: any): string {
  return data?.currency || data?.payment?.currency || "USD";
}

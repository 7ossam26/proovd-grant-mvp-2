import type Stripe from "stripe";
import type { PilotCharge, PilotResult } from "./stripe-client.js";

// Scoped to a connected seller. The platform scheduler creates subsequent
// payments, so there is no percentage fee on a Stripe subscription.
export async function pilotPayment(
  client: Stripe,
  input: PilotCharge,
): Promise<PilotResult> {
  const { account, order, attempt, amount, fee, period, monthly } = input;
  if (
    !/^acct_[a-zA-Z0-9]+$/.test(account) ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(fee) ||
    fee < 0 ||
    fee > amount ||
    !Number.isSafeInteger(period) ||
    period < 0 ||
    (period > 0 && (!monthly || fee !== 0))
  )
    throw Error("Invalid payment scope");
  const metadata = { pilot_order: order, attempt, period: String(period) };
  const opts = { stripeAccount: account };
  const create = { ...opts, idempotencyKey: "pilot-" + attempt };
  const validate = (obj: {
    livemode: boolean;
    metadata: Stripe.Metadata | null;
  }) => {
    if (
      obj.livemode ||
      Object.entries(metadata).some(([k, v]) => obj.metadata?.[k] !== v)
    )
      throw Error("Unmatched payment");
  };
  let intent: Stripe.PaymentIntent;
  if (!period) {
    const target = input.returnUrl;
    if (!target || new URL(target).protocol !== "https:")
      throw Error("Missing return route");
    const session = input.lookup
      ? await client.checkout.sessions.retrieve(
          input.lookup,
          { expand: ["payment_intent.latest_charge.balance_transaction"] },
          opts,
        )
      : await client.checkout.sessions.create(
          {
            mode: "payment",
            payment_method_types: ["card"],
            metadata,
            customer_creation: "always",
            success_url: target,
            cancel_url: target,
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: "usd",
                  unit_amount: amount,
                  product_data: { name: "Product access" },
                },
              },
            ],
            payment_intent_data: {
              metadata,
              statement_descriptor_suffix: "PROOVD",
              ...(monthly
                ? { setup_future_usage: "off_session" as const }
                : {}),
              ...(fee ? { application_fee_amount: fee } : {}),
            },
          },
          create,
        );
    validate(session);
    if (
      session.currency !== "usd" ||
      session.amount_total !== amount ||
      session.mode !== "payment" ||
      (input.lookup && session.id !== input.lookup)
    )
      throw Error("Checkout mismatch");
    if (session.status === "open" && input.expire) {
      await client.checkout.sessions.expire(session.id, {}, opts);
      return { id: session.id, status: "declined", fee };
    }
    if (session.status === "expired")
      return { id: session.id, status: "declined", fee };
    if (session.status !== "complete" || !session.payment_intent)
      return {
        id: session.id,
        status: "unknown",
        fee,
        ...(session.url ? { hosted: session.url } : {}),
      };
    intent =
      typeof session.payment_intent === "string"
        ? await client.paymentIntents.retrieve(
            session.payment_intent,
            { expand: ["latest_charge.balance_transaction"] },
            opts,
          )
        : session.payment_intent;
  } else {
    if (!input.customer.startsWith("cus_") || !input.method.startsWith("pm_"))
      throw Error("Missing billing authorization");
    try {
      intent = input.lookup
        ? await client.paymentIntents.retrieve(
            input.lookup,
            { expand: ["latest_charge.balance_transaction"] },
            opts,
          )
        : await client.paymentIntents.create(
            {
              currency: "usd",
              amount,
              payment_method_types: ["card"],
              customer: input.customer,
              payment_method: input.method,
              confirm: true,
              off_session: true,
              metadata,
              statement_descriptor_suffix: "PROOVD",
              expand: ["latest_charge.balance_transaction"],
            },
            create,
          );
    } catch (e) {
      const failed = (e as { payment_intent?: Stripe.PaymentIntent })
        .payment_intent;
      if (!failed) throw e;
      intent = failed;
    }
  }
  validate(intent);
  const customer =
    typeof intent.customer === "string" ? intent.customer : intent.customer?.id;
  const method =
    typeof intent.payment_method === "string"
      ? intent.payment_method
      : intent.payment_method?.id;
  if (
    intent.currency !== "usd" ||
    intent.amount !== amount ||
    (intent.application_fee_amount ?? 0) !== fee ||
    (period &&
      (customer !== input.customer ||
        method !== input.method ||
        (input.lookup && input.lookup !== intent.id)))
  )
    throw Error("Charge mismatch");
  if (intent.status === "succeeded") {
    const charge = intent.latest_charge;
    if (
      intent.amount_received !== amount ||
      !charge ||
      typeof charge === "string" ||
      !charge.paid ||
      charge.amount !== amount ||
      (charge.application_fee_amount ?? 0) !== fee ||
      (monthly && (!customer || !method))
    )
      throw Error("Charge needs reconciliation");
    const tx = charge.balance_transaction;
    if (!tx || typeof tx === "string")
      return { id: input.lookup ?? intent.id, status: "unknown", fee };
    if (
      tx.currency !== "usd" ||
      tx.amount !== amount ||
      tx.net !== tx.amount - tx.fee
    )
      throw Error("Settlement mismatch");
    return {
      id: intent.id,
      status: "succeeded",
      fee,
      charge: charge.id,
      applicationFee: typeof charge.application_fee === "string" ? charge.application_fee : charge.application_fee?.id,
      processing: tx.fee_details
        .filter((x) => x.type !== "application_fee")
        .reduce((sum, x) => sum + x.amount, 0),
      ...(customer && method ? { customer, method } : {}),
    };
  }
  return {
    id: period ? intent.id : (input.lookup ?? intent.id),
    status: ["canceled", "requires_payment_method"].includes(intent.status)
      ? "declined"
      : "unknown",
    fee,
  };
}

export async function pilotCredit(
  client: Stripe,
  id: string,
  destination: string,
  amount: number,
  obligation: string,
) {
  const t = await client.transfers.retrieve(id);
  if (
    t.id !== id ||
    t.livemode ||
    t.destination !== destination ||
    t.amount !== amount ||
    t.currency !== "usd" ||
    t.metadata.obligation !== obligation ||
    t.reversed ||
    t.amount_reversed
  )
    throw Error("Transfer needs review");
  if (typeof t.destination_payment !== "string") return false;
  const payment = await client.charges.retrieve(
    t.destination_payment,
    { expand: ["balance_transaction"] },
    { stripeAccount: destination },
  );
  const b = payment.balance_transaction;
  return !!(
    payment.paid &&
    !payment.livemode &&
    payment.amount === amount &&
    payment.currency === "usd" &&
    b &&
    typeof b !== "string" &&
    b.status === "available" &&
    b.amount === amount &&
    b.currency === "usd"
  );
}

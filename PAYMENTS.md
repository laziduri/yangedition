# Taking payments: Stripe + Supabase

The shop's checkout can run in two modes:

- **Email orders** (the default): the customer's order is emailed to the gallery. Nothing to set up.
- **Stripe**: the customer pays by card (and PayNow, if you switch it on in Stripe) on Stripe's own page.
  This turns on when `checkoutApi` is filled in `data/config.js`.

## How it works

1. The checkout page sends the bag and the customer's details to a small function on Supabase.
2. That function looks up every price in its own copy of the catalog, saves the order as *pending*,
   asks Stripe for a payment page, and sends the customer there. A price sent by a browser is never used.
3. Stripe tells a second function when the payment succeeds, and only that marks the order *paid*.
4. The customer lands on `thanks.html`, which asks a third function for the order's status.

Your Stripe **secret** key lives only in Supabase's secrets. It is never in this repository or on the website.
The publishable key (`pk_live_…`) is not needed at all, because the shop uses Stripe's hosted payment page.

Pieces priced in US dollars are charged in US dollars, and Singapore-dollar pieces in Singapore dollars.
A bag with both is paid in two steps, and delivery is only charged once.

## One-time setup

You need a Supabase project and your Stripe account. Start with Stripe's **test** keys; switch to live ones at the end.

```bash
supabase login
```

```bash
supabase link --project-ref YOUR_PROJECT_REF
```

```bash
supabase db push
```

Set the secrets. Type the Stripe key yourself; do not paste it into chats or commit it.
`SITE_URLS` is the address or addresses the shop is served from, comma-separated, main one first.

```bash
supabase secrets set STRIPE_SECRET_KEY=sk_test_xxx SITE_URLS=https://YOUR-SHOP-ADDRESS
```

```bash
supabase functions deploy create-checkout stripe-webhook order-status
```

Then, in the Stripe dashboard, under Developers → Webhooks, add an endpoint:

- URL: `https://YOUR_PROJECT_REF.supabase.co/functions/v1/stripe-webhook`
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
  `checkout.session.async_payment_failed`, `checkout.session.expired`

Copy the endpoint's signing secret (`whsec_…`) and store it:

```bash
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_xxx
```

Finally, in `data/config.js`:

```js
checkoutApi: 'https://YOUR_PROJECT_REF.supabase.co/functions/v1',
```

Make a test purchase with card `4242 4242 4242 4242`, any future date, any CVC. Check that the order shows as
`paid` in Supabase (Table editor → `orders`). When you are happy, repeat the two `secrets set` commands with your
live key and the live webhook's signing secret.

## Day to day

- **Orders** are in Supabase, Table editor → `orders`. Amounts are in cents.
- **Emails**: switch on customer receipts and "successful payment" notifications in Stripe's settings.
- **Prices or products changed?** Rebuild the server's catalog and redeploy, or the server will refuse or misprice new pieces:

```bash
node tools/build-catalog.mjs && supabase functions deploy create-checkout
```

## Checking it without keys

```bash
deno test --allow-read supabase/functions/_shared/checks_test.ts
```

```bash
deno run -A tools/dry-run.ts
```

To click through the whole checkout on your own computer with a stand-in for Stripe, run this, set
`checkoutApi: 'http://127.0.0.1:9200'` in `data/config.js`, and remember to set it back afterwards:

```bash
deno run -A tools/dev-payments.ts
```

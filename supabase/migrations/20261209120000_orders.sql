-- Orders placed through the shop's checkout.
-- Money is stored in minor units (cents) with its currency, exactly as it is charged.
create table if not exists public.orders (
  id                    uuid primary key default gen_random_uuid(),
  number                text not null unique,                         -- YE-XXXXXXXX, shown to the customer
  created_at            timestamptz not null default now(),
  status                text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'cancelled')),
  currency              text not null check (currency in ('SGD', 'USD')),
  subtotal              integer not null check (subtotal >= 0),
  shipping              integer not null default 0 check (shipping >= 0),
  total                 integer not null check (total >= 0),
  items                 jsonb not null,                               -- the priced lines: id, name, artist, opt, qty, unit, cur
  customer_name         text not null,
  customer_email        text not null,
  customer_phone        text,
  method                text not null check (method in ('collect', 'deliver')),
  address               text,
  note                  text,
  linked_order          text,                                         -- the first order, when a two-currency bag is paid in two steps
  stripe_session_id     text unique,
  stripe_payment_intent text,
  paid_at               timestamptz
);

create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- Row-level security is on and there are no policies: the public keys can neither read nor write orders.
-- Only the edge functions, which use the service role, touch this table. View orders in the Supabase dashboard.
alter table public.orders enable row level security;

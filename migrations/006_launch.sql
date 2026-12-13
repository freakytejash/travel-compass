CREATE TABLE transport_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  context_key text NOT NULL,
  option_key text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL,
  source_url text NOT NULL,
  checked_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE(trip_id, context_key, option_key)
);
CREATE INDEX transport_quotes_user ON transport_quotes(user_id);
CREATE TABLE partner_clicks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider text NOT NULL CHECK(provider IN ('booking','viator')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE plan_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  trip_id uuid REFERENCES trips(id) ON DELETE SET NULL,
  amount_cents integer NOT NULL CHECK(amount_cents > 0),
  currency text NOT NULL DEFAULT 'eur',
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','paid','reviewing','delivered','refunded')),
  stripe_session_id text UNIQUE,
  payment_intent_id text UNIQUE,
  checkout_url text,
  checkout_expires_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plan_orders_user ON plan_orders(user_id);

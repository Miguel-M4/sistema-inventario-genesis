BEGIN;

CREATE TABLE IF NOT EXISTS public.whatsapp_config (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  activo BOOLEAN NOT NULL DEFAULT FALSE,
  tipo_destinatario TEXT NOT NULL DEFAULT 'individual'
    CHECK (tipo_destinatario IN ('individual', 'grupo')),
  destinatario TEXT NOT NULL DEFAULT '',
  notificar_stock_minimo BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.whatsapp_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.whatsapp_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.whatsapp_config TO service_role;

COMMIT;

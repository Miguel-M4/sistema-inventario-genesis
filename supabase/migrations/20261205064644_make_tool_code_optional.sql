BEGIN;

ALTER TABLE public.herramientas
  ALTER COLUMN codigo_unico DROP NOT NULL;

UPDATE public.herramientas
SET codigo_unico = NULL
WHERE btrim(codigo_unico) = '';

COMMIT;

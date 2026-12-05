ALTER TABLE public.movimientos_kardex
  ADD COLUMN IF NOT EXISTS usuario_nombre TEXT;

UPDATE public.movimientos_kardex AS movimiento
SET usuario_nombre = usuario.nombre
FROM public.usuarios AS usuario
WHERE movimiento.usuario_id = usuario.id
  AND NULLIF(BTRIM(movimiento.usuario_nombre), '') IS NULL;

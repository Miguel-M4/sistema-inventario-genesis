BEGIN;

UPDATE public.herramientas
SET estado = CASE estado
  WHEN 'reparacion' THEN 'en_reparacion'
  WHEN 'danado' THEN 'dañado'
  ELSE estado
END
WHERE estado IN ('reparacion', 'danado');

ALTER TABLE public.herramientas
  DROP CONSTRAINT IF EXISTS herramientas_estado_check;

ALTER TABLE public.herramientas
  ADD CONSTRAINT herramientas_estado_check
  CHECK (estado IN ('disponible', 'en_uso', 'en_reparacion', 'dañado'));

COMMIT;

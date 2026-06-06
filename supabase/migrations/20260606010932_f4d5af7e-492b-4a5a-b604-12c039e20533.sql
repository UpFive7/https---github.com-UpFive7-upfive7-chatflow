ALTER TABLE public.channels
  ADD COLUMN IF NOT EXISTS evolution_token text,
  ADD COLUMN IF NOT EXISTS evolution_instance_id text;
CREATE INDEX IF NOT EXISTS idx_channels_evolution_token ON public.channels(evolution_token);
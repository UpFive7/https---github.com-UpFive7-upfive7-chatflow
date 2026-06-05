ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS evolution_instance text;
ALTER TABLE public.channels ALTER COLUMN worker_url DROP NOT NULL;
ALTER TABLE public.channels ALTER COLUMN worker_token DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS channels_evolution_instance_key ON public.channels(evolution_instance) WHERE evolution_instance IS NOT NULL;
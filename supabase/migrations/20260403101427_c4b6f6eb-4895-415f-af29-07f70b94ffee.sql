ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS imagekit_file_id text;
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS imagekit_url text;
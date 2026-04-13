CREATE TABLE public.gmail_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  expires_at timestamp with time zone NOT NULL,
  email text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

ALTER TABLE public.gmail_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own gmail tokens" ON public.gmail_tokens FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own gmail tokens" ON public.gmail_tokens FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own gmail tokens" ON public.gmail_tokens FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own gmail tokens" ON public.gmail_tokens FOR DELETE USING (auth.uid() = user_id);
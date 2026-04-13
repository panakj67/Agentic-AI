
-- 1. Drop SELECT policy on gmail_tokens to prevent OAuth token exposure to client
DROP POLICY IF EXISTS "Users can view own gmail tokens" ON public.gmail_tokens;

-- 2. Add DELETE and UPDATE policies on messages table
CREATE POLICY "Users can delete own messages" ON public.messages
  FOR DELETE TO public
  USING (EXISTS (SELECT 1 FROM conversations c WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()));

CREATE POLICY "Users can update own messages" ON public.messages
  FOR UPDATE TO public
  USING (EXISTS (SELECT 1 FROM conversations c WHERE c.id = messages.conversation_id AND c.user_id = auth.uid()));

-- 3. Add UPDATE policy on storage.objects for documents bucket
CREATE POLICY "Users can update own documents" ON storage.objects
  FOR UPDATE TO public
  USING (bucket_id = 'documents' AND (auth.uid())::text = (storage.foldername(name))[1]);

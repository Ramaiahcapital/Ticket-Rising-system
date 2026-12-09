-- Per-user branch scope for "All branch stationary ordering" (order on behalf of branches).
--
-- Admin assigns which branches a user can place stationary orders for.
-- The user must also have the `stationary_order_on_behalf` permission override/role default.
--
-- Run this manually in Supabase SQL Editor (or with DB credentials).

CREATE TABLE IF NOT EXISTS public.user_stationary_delegate_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  "branchId" uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "createdBy" uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  UNIQUE ("userId", "branchId")
);

CREATE INDEX IF NOT EXISTS user_stationary_delegate_branches_user_idx
  ON public.user_stationary_delegate_branches ("userId");

CREATE INDEX IF NOT EXISTS user_stationary_delegate_branches_branch_idx
  ON public.user_stationary_delegate_branches ("branchId");

ALTER TABLE public.user_stationary_delegate_branches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_stationary_delegate_branches_select_own" ON public.user_stationary_delegate_branches;
CREATE POLICY "user_stationary_delegate_branches_select_own"
  ON public.user_stationary_delegate_branches
  FOR SELECT
  USING (auth.uid() = "userId");

NOTIFY pgrst, 'reload schema';

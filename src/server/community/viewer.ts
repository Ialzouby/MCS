import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { adminClient } from './supabase-admin';

export type Viewer = {
  id: string;
  email: string;
  displayName: string | null;
  role: 'member' | 'staff' | 'moderator' | 'admin';
  status: 'applicant' | 'active' | 'suspended' | 'removed';
  cohort: 'adult' | 'teen' | null;
  verified: boolean;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await adminClient().from('accounts')
    .select('role, status, cohort, display_name, email_verified_at')
    .eq('id', user.id).maybeSingle();
  if (!data) return null;
  return {
    id: user.id,
    email: user.email ?? '',
    displayName: data.display_name,
    role: data.role,
    status: data.status,
    cohort: data.cohort,
    verified: Boolean(data.email_verified_at ?? user.email_confirmed_at),
  };
});

type ActiveMember = Viewer & { status: 'active'; cohort: 'adult'; verified: true };

export const isActiveMember = (viewer: Viewer | null): viewer is ActiveMember =>
  Boolean(viewer?.verified && viewer.status === 'active' && viewer.cohort === 'adult');

export const isReviewer = (viewer: Viewer | null): viewer is ActiveMember =>
  isActiveMember(viewer) && (viewer.role === 'admin' || viewer.role === 'moderator');

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

'use client';

import { useEffect, useState } from 'react';
import { api, messageFor } from '@/components/community/api';

export type Overview = {
  days: number;
  counts: { pendingApplications: number; followUps: number; activeMembers: number; messages: number; activeGroups: number;
    openCases: number; urgentCases: number; memberReports: number; screeningFlags: number; reviewMinutes: number | null };
  activity: { date: string; total: number }[];
  sentiment: { analyzed: number; pending: number; unavailable: number; minimum: number; breakdown: { label: string; count: number }[] | null };
  services: { screening: boolean; sentiment: boolean; screeningPending: number };
};

export type Application = {
  id: string; name: string; cohort: string; status: string; submitted: number; decided: number | null;
};
export type ApplicationDetail = Application & {
  email: string; verified: number; reviewDate: number | null; connections: string[]; reason: string; referral: string;
  rules: string; followUp: string | null;
};

export type CaseSummary = {
  id: string; source: string; category: string; status: string; severity: string; assignedTo: string | null; kind: string; created: number;
};
export type CaseDetail = CaseSummary & {
  scoped: boolean;
  evidence: { explanation: string; resolution: string | null; message: {
    id: string; body: string; status: string; sender: string; time: number; canActOnAccount: boolean;
    postingDisabled: boolean; accountStatus: string;
    analysis: { screening?: { status: string; result: { category: string; severity: string } | null };
      sentiment?: { status: string; result: string | null } };
  } | null } | null;
  timeline: { action: string; note: string; created: number; name: string }[];
};

export function phrase(value: string) {
  const words = value.replaceAll('_', ' ');
  return words ? words[0].toUpperCase() + words.slice(1) : '';
}

export function dateTime(value: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(value);
}

export function useAdminResource<T>(path: string | null, revision: number) {
  const [result, setResult] = useState<{ path: string; value: T | null; error: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    void api<T>(path, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setResult({ path, value, error: '' });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, value: null, error: messageFor(error) });
    });
    return () => controller.abort();
  }, [path, revision]);
  return { data: result?.path === path ? result.value : null, error: result?.path === path ? result.error : '' };
}

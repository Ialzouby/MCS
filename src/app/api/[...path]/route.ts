import { after } from 'next/server';
import { previewDatabase, previewEnabled } from '@/server/portal/database';
import { dispatch, isLoopback, previewError, previewResponse } from '@/server/portal/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!previewEnabled() || !isLoopback(request)) return previewResponse({ error: 'Not found.' }, 404);
  try {
    // Request, storage and credentials in this adapter are limited to fictional loopback fixtures.
    return await dispatch(previewDatabase(), request, (await params).path, after);
  } catch (error) {
    return previewError(error);
  }
}

export { handle as GET, handle as POST, handle as PATCH };

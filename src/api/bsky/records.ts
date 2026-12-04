import { XRPCError } from '@atproto/api';

// A record the repo does not hold reads as undefined.
export async function orMissing<T>(request: Promise<T>) {
  try {
    return await request;
  } catch (error) {
    if (error instanceof XRPCError && error.error === 'RecordNotFound') return undefined;
    throw error;
  }
}

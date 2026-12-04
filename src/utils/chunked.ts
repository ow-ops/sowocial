const CHUNK = 5;

export const chunked = <T>(items: Iterable<T>): T[][] => {
  const all = [...items];
  return Array.from({ length: Math.ceil(all.length / CHUNK) }, (_, i) => all.slice(i * CHUNK, (i + 1) * CHUNK));
};

// Runs a chunk at a time and reports after each one. Answers how many items ran.
export async function runChunked<T>(items: T[], run: (item: T) => Promise<unknown>, onProgress: (done: number, total: number) => void) {
  let done = 0;
  for (const chunk of chunked(items)) {
    await Promise.all(chunk.map(run));
    done += chunk.length;
    onProgress(done, items.length);
  }
  return done;
}

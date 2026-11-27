/** Let the loading state paint, and avoid a flash on very fast local uploads. */
export async function withUploadFeedback(work: () => Promise<void>): Promise<void> {
  const visibleUntil = performance.now() + 700;
  await new Promise<void>((resolve) => {
    const fallback = window.setTimeout(resolve, 100);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.clearTimeout(fallback);
      resolve();
    }));
  });
  try {
    await work();
  } finally {
    const remaining = visibleUntil - performance.now();
    if (remaining > 0) await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
  }
}

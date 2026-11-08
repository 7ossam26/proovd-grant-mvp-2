/** A UI walkthrough shortcut, never an email-verification or session claim. */
export function canSkipEmailForLocalTesting({ dev, mode, hostname }: {
  dev: boolean;
  mode: string;
  hostname: string;
}): boolean {
  return dev && mode === 'development'
    && ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

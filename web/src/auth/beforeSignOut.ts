import { BEFORE_SIGN_OUT_MS } from "@postern/jmap";

export { BEFORE_SIGN_OUT_MS };

export type BeforeSignOutHook = () => Promise<unknown> | unknown;

const hooks = new Set<BeforeSignOutHook>();

export function onBeforeSignOut(hook: BeforeSignOutHook): () => void {
  hooks.add(hook);
  return () => {
    hooks.delete(hook);
  };
}

export async function runBeforeSignOut(ms: number = BEFORE_SIGN_OUT_MS): Promise<void> {
  if (hooks.size === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  try {
    await Promise.race([Promise.allSettled([...hooks].map((hook) => Promise.resolve().then(hook))), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

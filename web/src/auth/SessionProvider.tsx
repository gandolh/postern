import {
  AuthSession,
  JmapClient,
  JmapNetworkError,
  type FetchLike,
  type SessionStore,
  type SignInOutcome,
} from "@postern/jmap";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { clearPendingPatches } from "../actions/bus";
import { clearUndo } from "../actions/undo";
import { BEFORE_SIGN_OUT_MS, runBeforeSignOut } from "./beforeSignOut";
import { API_BASE, redirectUri } from "./config";
import { SessionContext, type SignedInSession } from "./context";
import { SessionExpiredDialog } from "./SessionExpiredDialog";
import { browserSessionStore } from "./sessionStore";
import { ResumingPage, SignInPage, type SignInNotice } from "./SignInPage";
import { useActivity } from "./useActivity";

export interface SessionProviderProps {
  children: ReactNode;
  baseUrl?: string;
  fetch?: FetchLike;
  idleTimeoutMs?: number;
  store?: SessionStore;
}

type View =
  | { kind: "resuming"; auth: AuthSession }
  | { kind: "signedOut"; auth: AuthSession; notice?: SignInNotice }
  | { kind: "signedIn"; auth: AuthSession; session: SignedInSession; expired: boolean };

function forgetTheSession(): void {
  clearUndo();
  clearPendingPatches();
  window.history.replaceState(null, "", redirectUri());
}

export function SessionProvider({ children, baseUrl = API_BASE, fetch, idleTimeoutMs, store }: SessionProviderProps) {
  const [options] = useState(() => ({ baseUrl, fetch, idleTimeoutMs, store: store ?? browserSessionStore }));
  const createAuth = useCallback(
    () =>
      new AuthSession({
        baseUrl: options.baseUrl,
        redirectUri: redirectUri(),
        fetch: options.fetch,
        idleTimeoutMs: options.idleTimeoutMs,
        beforeSignOutMs: BEFORE_SIGN_OUT_MS,
        store: options.store,
      }),
    [options],
  );
  const [view, setView] = useState<View>(() => {
    const auth = createAuth();
    return auth.resumable() ? { kind: "resuming", auth } : { kind: "signedOut", auth };
  });
  const { auth } = view;
  const shown = useRef<AuthSession | null>(null);

  useEffect(() => {
    const offBeforeSignOut = auth.onBeforeSignOut(() => runBeforeSignOut(BEFORE_SIGN_OUT_MS));
    const unsubscribe = auth.onStatus((event) => {
      if (event.status === "signedOut") {
        if (shown.current === auth) {
          shown.current = null;
          forgetTheSession();
        }
        setView({ kind: "signedOut", auth: createAuth(), notice: event.reason === "idle" ? "idle" : undefined });
      } else {
        const expired = event.status === "expired";
        setView((current) =>
          current.kind === "signedIn" && current.auth === auth && current.expired !== expired
            ? { ...current, expired }
            : current,
        );
      }
    });
    return () => {
      offBeforeSignOut();
      unsubscribe();
      void auth.signOut();
    };
  }, [auth, createAuth]);

  useActivity(auth, view.kind === "signedIn");

  const openApp = useCallback(async (): Promise<void> => {
    const client = new JmapClient({ baseUrl: options.baseUrl, auth, fetch: options.fetch });
    try {
      await client.connect();
    } catch (err) {
      await auth.signOut();
      throw err;
    }
    const account = auth.account;
    if (!account) throw new Error("Signed in without an account");
    const session: SignedInSession = {
      client,
      account: account.name ? { username: account.username, name: account.name } : { username: account.username },
      signOut: () => auth.signOut("user"),
    };
    shown.current = auth;
    setView({ kind: "signedIn", auth, session, expired: false });
  }, [auth, options]);

  const signIn = useCallback(
    async (username: string, password: string, mfaToken?: string): Promise<SignInOutcome> => {
      const outcome = await auth.signIn(username, password, { mfaToken });
      if (outcome === "mfaRequired") return outcome;
      await openApp();
      return "signedIn";
    },
    [auth, openApp],
  );

  const resuming = view.kind === "resuming";
  useEffect(() => {
    if (!resuming) return;
    let live = true;
    const show = (notice?: SignInNotice) =>
      setView((current) =>
        current.kind === "signedIn"
          ? current
          : { kind: "signedOut", auth: current.auth, ...(notice ? { notice } : {}) },
      );
    void auth.resume().then(async (outcome) => {
      if (!live || outcome === "cancelled") return;
      if (outcome !== "resumed") {
        show(outcome === "idle" ? "idle" : outcome === "unreachable" ? "offline" : undefined);
        return;
      }
      try {
        await openApp();
      } catch (err) {
        if (live) show(err instanceof JmapNetworkError ? "offline" : undefined);
      }
    });
    return () => {
      live = false;
    };
  }, [resuming, auth, openApp]);

  const signInAgain = useCallback(
    (_username: string, password: string, mfaToken?: string): Promise<SignInOutcome> => {
      const username = auth.account?.username;
      if (!username) return Promise.reject(new Error("No account to sign in again"));
      return auth.signIn(username, password, { mfaToken });
    },
    [auth],
  );

  if (view.kind === "resuming") return <ResumingPage />;
  if (view.kind === "signedOut") return <SignInPage onSignIn={signIn} notice={view.notice} />;

  return (
    <SessionContext.Provider value={view.session}>
      {children}
      {view.expired ? (
        <SessionExpiredDialog
          username={view.session.account.username}
          onSignIn={signInAgain}
          onSignOut={() => void view.session.signOut()}
        />
      ) : null}
    </SessionContext.Provider>
  );
}

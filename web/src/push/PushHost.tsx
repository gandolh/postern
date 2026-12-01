import type { EmailPushConfig, Id, JmapClient } from "@postern/jmap";
import { useEffect, useState } from "react";
import { useAccount, useJmap } from "../auth";
import type { LabelsStore } from "../labels/labelsStore";
import { useLabelsStore } from "../labels/useLabels";
import { setActiveWebPush } from "./active";
import { onBeforeSignOut } from "./beforeSignOut";
import { browserPush } from "./browser";
import { setSignedIn } from "./register";
import { verificationInbox } from "./verification";
import { EMAIL_PUSH_PROPERTIES, WebPush } from "./webPush";

export const WEB_PUSH_VAPID = "urn:ietf:params:jmap:webpush-vapid";
export const EMAIL_PUSH = "urn:ietf:params:jmap:emailpush";

export function vapidKeyOf(client: JmapClient): string | null {
  const capability = client.session?.capabilities?.[WEB_PUSH_VAPID] as { applicationServerKey?: unknown } | undefined;
  return typeof capability?.applicationServerKey === "string" && capability.applicationServerKey !== ""
    ? capability.applicationServerKey
    : null;
}

async function emailPushConfig(client: JmapClient, labels: LabelsStore): Promise<Record<Id, EmailPushConfig> | null> {
  if (!client.session?.hasCapability(EMAIL_PUSH)) return null;
  let inbox = labels.mailboxIdForRole("inbox");
  if (!inbox) {
    await labels.sync();
    inbox = labels.mailboxIdForRole("inbox");
  }
  if (!inbox) return null;
  return { [client.accountId]: { filter: { inMailbox: inbox }, properties: [...EMAIL_PUSH_PROPERTIES] } };
}

function makeWebPush(client: JmapClient, username: string, labels: LabelsStore): WebPush | null {
  if (!client.pushSubscription || !client.session) return null;
  return new WebPush({
    username,
    vapidKey: vapidKeyOf(client),
    server: client.pushSubscription,
    browser: browserPush,
    inbox: verificationInbox,
    emailPush: () => emailPushConfig(client, labels),
  });
}

export function PushHost() {
  const client = useJmap();
  const { username } = useAccount();
  const labels = useLabelsStore();
  const [push] = useState(() => makeWebPush(client, username, labels));

  useEffect(() => {
    setSignedIn(true);
    if (!push) return () => setSignedIn(false);
    setActiveWebPush(push);
    void push.refresh();
    const offSignOut = onBeforeSignOut(() => push.forget());
    return () => {
      offSignOut();
      setSignedIn(false);
      setActiveWebPush(null);
      void push.dropBrowserSubscription();
    };
  }, [push]);

  return null;
}

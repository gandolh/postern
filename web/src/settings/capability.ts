import type { JmapClient } from "@postern/jmap";

export function serverHas(client: JmapClient, urn: string): boolean {
  try {
    return client.session.hasCapability(urn);
  } catch {
    return false;
  }
}

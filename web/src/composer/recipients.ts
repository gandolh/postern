import type { EmailAddress, JmapClient } from "@postern/jmap";
import { contactsDirectory } from "../contacts/directory";
import { SentRecipients } from "../contacts/other";
import { rankCandidates } from "../contacts/ranking";

export { RECENT_SENT_MESSAGES } from "../contacts/other";

export interface RecipientSuggestion {
  name: string | null;
  email: string;
}

export interface RecipientSource {
  suggest(query: string, limit: number, signal?: AbortSignal): Promise<RecipientSuggestion[]>;
  remember(addresses: readonly EmailAddress[]): void;
}

class ContactsAndOthers implements RecipientSource {
  readonly #sent: SentRecipients;
  readonly #client: JmapClient;

  constructor(client: JmapClient) {
    this.#client = client;
    this.#sent = new SentRecipients(client);
  }

  async suggest(query: string, limit: number, signal?: AbortSignal): Promise<RecipientSuggestion[]> {
    if (!query.trim()) return [];
    const directory = contactsDirectory(this.#client);
    try {
      await directory.ensureFresh(signal);
    } catch {
      // ensureFresh never rejects; belt and braces for a faulty client.
    }
    const others = await this.#sent.all(signal).catch(() => []);
    const ranked = rankCandidates([...directory.candidates(query), ...others], query, limit);
    return ranked.map(({ name, email }) => ({ name, email }));
  }

  remember(addresses: readonly EmailAddress[]): void {
    this.#sent.remember(addresses);
  }
}

const sources = new WeakMap<JmapClient, RecipientSource>();

export function recipientSource(client: JmapClient): RecipientSource {
  let source = sources.get(client);
  if (!source) {
    source = new ContactsAndOthers(client);
    sources.set(client, source);
  }
  return source;
}

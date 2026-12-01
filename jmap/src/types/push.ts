import type { Id, UTCDate } from "./core.js";
import type { EmailFilter } from "./mail.js";

export type TypeState = Record<string, string>;

export interface StateChange {
  "@type": "StateChange";
  changed: Record<Id, TypeState>;
}

export interface PushKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscription {
  id: Id;
  deviceClientId: string;
  url: string;
  keys: PushKeys | null;
  verificationCode: string | null;
  expires: UTCDate | null;
  types: string[] | null;
  emailPush?: Record<Id, EmailPushConfig> | null;
}

/**
 * Stalwart's `urn:ietf:params:jmap:emailpush` extension (0.16.25), keyed by
 * account id on a PushSubscription: on delivery of a message that matches
 * `filter`, the server pushes an `EmailPush` object carrying the listed Email
 * `properties` instead of a bare StateChange. The payload is encrypted to the
 * subscription's `keys` (RFC 8291), so the push service sees only ciphertext.
 */
export interface EmailPushConfig {
  filter?: EmailFilter | null;
  properties?: string[];
  urgency?: "very-low" | "low" | "normal" | "high";
}

export interface EmailPushObject {
  "@type": "EmailPush";
  accountId: Id;
  emails: Record<string, unknown>[];
  state?: string;
}

export interface PushVerification {
  "@type": "PushVerification";
  pushSubscriptionId: Id;
  verificationCode: string;
}

export interface PushSubscriptionCreate {
  deviceClientId: string;
  url: string;
  keys?: PushKeys | null;
  expires?: UTCDate | null;
  types?: string[] | null;
  emailPush?: Record<Id, EmailPushConfig> | null;
}

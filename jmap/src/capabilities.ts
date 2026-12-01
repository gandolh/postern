export const Capability = {
  Core: "urn:ietf:params:jmap:core",
  Mail: "urn:ietf:params:jmap:mail",
  Submission: "urn:ietf:params:jmap:submission",
  VacationResponse: "urn:ietf:params:jmap:vacationresponse",
  Sieve: "urn:ietf:params:jmap:sieve",
  Quota: "urn:ietf:params:jmap:quota",
  Contacts: "urn:ietf:params:jmap:contacts",
  Blob: "urn:ietf:params:jmap:blob",
  WebPushVapid: "urn:ietf:params:jmap:webpush-vapid",
  WebSocket: "urn:ietf:params:jmap:websocket",
} as const;

export type CapabilityUrn = (typeof Capability)[keyof typeof Capability];

const BY_TYPE: Record<string, string> = {
  Core: Capability.Core,
  PushSubscription: Capability.Core,
  Mailbox: Capability.Mail,
  Thread: Capability.Mail,
  Email: Capability.Mail,
  SearchSnippet: Capability.Mail,
  Identity: Capability.Submission,
  EmailSubmission: Capability.Submission,
  VacationResponse: Capability.VacationResponse,
  SieveScript: Capability.Sieve,
  Quota: Capability.Quota,
  AddressBook: Capability.Contacts,
  ContactCard: Capability.Contacts,
  Blob: Capability.Blob,
};

export function capabilityOf(method: string): string | undefined {
  const type = method.slice(0, method.indexOf("/"));
  return BY_TYPE[type];
}

export function typeOf(method: string): string {
  const slash = method.indexOf("/");
  return slash < 0 ? method : method.slice(0, slash);
}

export function takesAccountId(method: string): boolean {
  const type = typeOf(method);
  return type !== "PushSubscription" && type !== "Core";
}

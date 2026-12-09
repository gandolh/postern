import type { EmailAddress, Id } from "@postern/jmap";

export type ComposeMode = "new" | "reply" | "replyAll" | "forward";

export interface ComposeOptions {
  mode?: ComposeMode;
  emailId?: Id;
  threadId?: Id;
  draftId?: Id;
  to?: EmailAddress[];
  cc?: EmailAddress[];
  bcc?: EmailAddress[];
  subject?: string;
  body?: string;
  display?: "docked" | "fullscreen" | "inline";
}

import type { SignInOutcome } from "@postern/jmap";
import { Modal } from "../components/ui/Modal";
import { SignInForm } from "./SignInForm";

export interface SessionExpiredDialogProps {
  open?: boolean;
  username: string;
  onSignIn: (username: string, password: string, mfaToken?: string) => Promise<SignInOutcome>;
  onSignOut: () => void;
}

export function SessionExpiredDialog({ open = true, username, onSignIn, onSignOut }: SessionExpiredDialogProps) {
  return (
    <Modal
      open={open}
      className="w-full max-w-md rounded-xl border border-border bg-surface px-8 pt-10 pb-8 text-text shadow-lg"
      dismissible={false}
      onClose={() => {}}
      initialFocus="input[name=password]"
    >
      <Modal.Title className="sr-only">Session expired</Modal.Title>
      <SignInForm
        onSignIn={onSignIn}
        username={username}
        headingLevel={2}
        title="Your session expired"
        subtitle="Enter your password to keep going. Nothing you were doing is lost."
        secondary={
          <button
            type="button"
            className="cursor-pointer bg-transparent py-2 font-medium text-accent hover:text-accent-hover hover:underline"
            onClick={onSignOut}
          >
            Sign out
          </button>
        }
      />
    </Modal>
  );
}

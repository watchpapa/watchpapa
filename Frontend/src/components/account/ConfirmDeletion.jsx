import { useEffect, useState } from "react";
import Button from "../ui/Button.jsx";
import Input from "../ui/Input.jsx";
import ErrorNote from "../ui/ErrorNote.jsx";
import { supabase } from "../../lib/supabase.js";
import {
  deleteAccount,
  forgetAskingAccount,
  hasAskedProvider,
  signInAgainWith,
  signInMethods,
} from "../../lib/accountDeletion.js";

const PROVIDER_NAMES = { google: "Google", github: "GitHub" };

// True once the person is back from a provider (or has no password and signed in
// moments ago), so no further proof is asked of them.
function useProvenByProvider(user, hasPassword) {
  const [isProven, setIsProven] = useState(false);
  useEffect(() => {
    if (hasPassword && !hasAskedProvider(window.sessionStorage)) return undefined;
    let isCurrent = true;
    supabase.rpc("signed_in_recently").then(({ data }) => {
      if (isCurrent) setIsProven(data === true);
    });
    return () => { isCurrent = false; };
  }, [user.id, hasPassword]);
  return isProven;
}

async function proveWithPassword(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return;
  throw new Error(error.code === "invalid_credentials" ? "That password is not right." : error.message);
}

// The last step: prove it is you, then delete. Calls onDeleted once the account is closed.
function ConfirmDeletion({ user, onDeleted }) {
  const { hasPassword, providers } = signInMethods(user);
  const isProven = useProvenByProvider(user, hasPassword);
  const needsPassword = hasPassword && !isProven;
  const [password, setPassword] = useState("");
  const [isUnderstood, setIsUnderstood] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState(null);

  const run = async (action) => {
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure?.message ?? "The account could not be deleted.");
      setIsDeleting(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    setIsDeleting(true);
    run(async () => {
      if (needsPassword) await proveWithPassword(user.email, password);
      await deleteAccount(supabase);
      forgetAskingAccount(window.sessionStorage);
      onDeleted();
    });
  };

  const signInAgain = (provider) =>
    run(() =>
      signInAgainWith(supabase, {
        provider,
        user,
        redirectTo: `${window.location.origin}/settings/delete-account`,
        storage: window.sessionStorage,
      }),
    );

  const providerButtons = !isProven && providers.map((provider) => (
    <Button key={provider} variant="secondary" onClick={() => signInAgain(provider)}>
      Sign in again with {PROVIDER_NAMES[provider] ?? provider}
    </Button>
  ));
  const canDelete = isProven || hasPassword;

  return (
    <form onSubmit={submit} className="space-y-4 py-4">
      {needsPassword && (
        <div className="max-w-sm">
          <label htmlFor="delete-password" className="mb-1.5 block text-sm font-medium text-text">Your password</label>
          <Input id="delete-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <p className="mt-1.5 text-xs text-text-faint">Forgot it? Sign out and reset it from the sign-in page.</p>
        </div>
      )}
      {providerButtons?.length > 0 && <div className="flex flex-wrap gap-2">{providerButtons}</div>}
      {canDelete && (
        <label className="flex items-start gap-2.5 text-sm text-text">
          <input type="checkbox" checked={isUnderstood} onChange={(event) => setIsUnderstood(event.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
          I understand that this cannot be undone.
        </label>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-col gap-2 sm:flex-row">
        {canDelete && (
          <Button type="submit" variant="danger" loading={isDeleting} disabled={!isUnderstood || (needsPassword && !password)}>
            Delete my account for good
          </Button>
        )}
        <Button to="/settings" variant="ghost">Keep my account</Button>
      </div>
    </form>
  );
}

export default ConfirmDeletion;

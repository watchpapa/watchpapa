import Button from "../ui/Button.jsx";
import ErrorNote from "../ui/ErrorNote.jsx";
import { supabase } from "../../lib/supabase.js";
import { forgetAskingAccount } from "../../lib/accountDeletion.js";

function OtherAccountNote({ email }) {
  const signOut = async () => {
    forgetAskingAccount(window.sessionStorage);
    await supabase.auth.signOut();
  };
  return (
    <div className="space-y-4">
      <ErrorNote inline>
        You are now signed in as {email}, not the account you started with. Nothing was deleted.
      </ErrorNote>
      <Button variant="secondary" onClick={signOut}>Sign out and start again</Button>
    </div>
  );
}

export default OtherAccountNote;

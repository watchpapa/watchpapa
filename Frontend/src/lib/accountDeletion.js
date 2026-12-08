// Closing an account from the browser. The Supabase client and the storage are passed in.

// Every upload gets a new name, so one folder can hold several files.
const AVATAR_LIST_LIMIT = 1000;
const ASKING_ACCOUNT_KEY = "watchpapa:delete-account:user";
const DELETED_KEY = "watchpapa:delete-account:done";

// The database refuses without a recent sign-in. Asked first, because the photos are
// gone for good before it gets the chance to.
async function requireRecentSignIn(client) {
  const { data: isRecent, error } = await client.rpc("signed_in_recently");
  if (error) throw error;
  if (!isRecent) throw new Error("Sign in again, then delete the account.");
}

// The uploaded photos go first, while the session can still reach them: the daily job
// that erases the rest of a closed account cannot delete stored files.
export async function deleteAccount(client) {
  await requireRecentSignIn(client);

  const { data } = await client.auth.getSession();
  const folder = data.session.user.id;
  const avatars = client.storage.from("avatars");

  const { data: files, error: listError } = await avatars.list(folder, { limit: AVATAR_LIST_LIMIT });
  if (listError) throw listError;
  if (files.length) {
    const { error: removeError } = await avatars.remove(files.map((file) => `${folder}/${file.name}`));
    if (removeError) throw removeError;
  }

  const { error } = await client.rpc("delete_account");
  if (error) throw error;
}

export function signInMethods(user) {
  const linked = user.app_metadata?.providers ?? [];
  const providers = linked.filter((provider) => provider !== "email");
  return { hasPassword: linked.includes("email") || providers.length === 0, providers };
}

// Leaves the page: the provider sends the person back to `redirectTo`.
export async function signInAgainWith(client, { provider, user, redirectTo, storage }) {
  storage.setItem(ASKING_ACCOUNT_KEY, user.id);
  const { error } = await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo, queryParams: { prompt: "select_account", login_hint: user.email } },
  });
  if (error) throw error;
}

// A provider lets people pick any of their accounts, so the one that comes back may
// not be the one that asked to be deleted.
export function isOtherAccount(storage, userId) {
  const asking = storage.getItem(ASKING_ACCOUNT_KEY);
  return asking !== null && asking !== userId;
}

export function hasAskedProvider(storage) {
  return storage.getItem(ASKING_ACCOUNT_KEY) !== null;
}

export function forgetAskingAccount(storage) {
  storage.removeItem(ASKING_ACCOUNT_KEY);
}

// Signing out redraws the whole app, so the goodbye cannot live in the page's state.
export function rememberDeletion(storage) {
  storage.setItem(DELETED_KEY, "yes");
}

export function wasJustDeleted(storage) {
  return storage.getItem(DELETED_KEY) !== null;
}

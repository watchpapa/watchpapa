// Closing an account from the browser. The Supabase client is passed in.

// Every upload gets a new name, so one folder can hold several files.
const AVATAR_LIST_LIMIT = 1000;

// The uploaded photos go first, while the session can still reach them: the daily job
// that erases the rest of a closed account cannot delete stored files.
export async function deleteAccount(client) {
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

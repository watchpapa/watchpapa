// Rows the database tests need over and over, written once.

// A user as the database sees one: a row in auth.users and the matching row in public.profile.
// Only the options that are given are written, so every other column keeps its default, and a
// test whose database does not have a column yet (timezone before migration 049, for example)
// can still create users. `sql` is the connection or the transaction the test works in.
export async function insertUser(
  sql,
  id,
  { isPrivate, timeZone, referralCode, isDeleted } = {},
) {
  await sql`insert into auth.users (id, email) values (${id}, ${`${id}@example.com`})`;
  const given = {
    is_private: isPrivate,
    timezone: timeZone,
    referral_code: referralCode,
    deleted_at: isDeleted ? new Date() : undefined,
  };
  const columns = Object.fromEntries(
    Object.entries(given).filter(([, value]) => value !== undefined),
  );
  await sql`insert into public.profile ${sql({ id, username: `user_${id.slice(-3)}`, ...columns })}`;
}

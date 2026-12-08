// SQL for announcements. Who may call what is decided by the routes.

export function listPublished(sql) {
  return sql`
    SELECT id, title, body, image_url, created_at
    FROM public.announcements
    WHERE archived = false
    ORDER BY created_at DESC
  `;
}

export function listAll(sql) {
  return sql`
    SELECT id, title, body, image_url, author_id, archived, archived_by, archived_at, created_at, updated_at
    FROM public.announcements
    ORDER BY created_at DESC
  `;
}

export async function insert(sql, { title, body, imageUrl, authorId }) {
  const [row] = await sql`
    INSERT INTO public.announcements (title, body, image_url, author_id)
    VALUES (${title}, ${body}, ${imageUrl}, ${authorId})
    RETURNING id, title, body, image_url, created_at
  `;
  return row;
}

// Undefined when there is no such announcement or it is archived.
export async function updatePublished(sql, { id, title, body, imageUrl }) {
  const [row] = await sql`
    UPDATE public.announcements
    SET title = ${title}, body = ${body}, image_url = ${imageUrl}, updated_at = now()
    WHERE id = ${id} AND archived = false
    RETURNING id, title, body, image_url, created_at
  `;
  return row;
}

export async function archive(sql, { id, archivedBy }) {
  await sql`
    UPDATE public.announcements
    SET archived = true, archived_by = ${archivedBy}, archived_at = now(), updated_at = now()
    WHERE id = ${id}
  `;
}

export async function restore(sql, id) {
  await sql`
    UPDATE public.announcements
    SET archived = false, archived_by = NULL, archived_at = NULL, updated_at = now()
    WHERE id = ${id}
  `;
}

export async function remove(sql, id) {
  await sql`DELETE FROM public.announcements WHERE id = ${id}`;
}

// The counts behind the admin dashboard.

export async function countEarlyAdopters(sql) {
  const [row] = await sql`
    SELECT COUNT(*)::int AS count FROM public.user_subscriptions WHERE is_early_adopter = true
  `;
  return row.count;
}

export function listEarlyAdopters(sql, { limit, offset }) {
  return sql`
    SELECT au.id, au.email, au.created_at, p.username
    FROM public.user_subscriptions us
    JOIN public.profile p ON p.id = us.profile_id
    JOIN auth.users au ON au.id = us.profile_id
    WHERE us.is_early_adopter = true AND p.deleted_at IS NULL
    ORDER BY au.created_at ASC
    LIMIT ${limit} OFFSET ${offset}
  `;
}

// Without deleted accounts, unlike countEarlyAdopters: those still hold a place.
export function countListedEarlyAdopters(sql) {
  return sql`
    SELECT COUNT(*)::int AS total
    FROM public.user_subscriptions us
    JOIN public.profile p ON p.id = us.profile_id
    WHERE us.is_early_adopter = true AND p.deleted_at IS NULL
  `;
}

// Users per effective plan; the same rules as get_effective_tier().
export function countPerTier(sql) {
  return sql`
    SELECT
      CASE
        WHEN us.tier IS NULL THEN 'free'
        WHEN us.tier = 'god' THEN 'god'
        WHEN us.expires_at IS NULL OR us.expires_at > now() THEN us.tier
        WHEN us.is_early_adopter = true THEN 'premium'
        ELSE 'free'
      END AS tier,
      COUNT(*)::int AS count
    FROM public.profile p
    LEFT JOIN public.user_subscriptions us ON us.profile_id = p.id
    WHERE p.deleted_at IS NULL
    GROUP BY 1
    ORDER BY count DESC
  `;
}

export async function countActivity(sql) {
  const [row] = await sql`
    SELECT
      (SELECT COUNT(*) FROM public.user_rating)::int          AS ratings,
      (SELECT COUNT(*) FROM public.watchlist_item)::int       AS watchlist_items,
      (SELECT COUNT(*) FROM public.watchlist)::int            AS watchlists,
      (SELECT COUNT(*) FROM public.user_followed_movies)::int AS followed_movies,
      (SELECT COUNT(*) FROM public.user_followed_shows)::int  AS followed_shows,
      (SELECT COUNT(*) FROM public.profile_favourite)::int    AS favourites,
      (SELECT COUNT(*) FROM public.profile WHERE deleted_at IS NULL)::int AS profiles
  `;
  return row;
}

export async function referralSummary(sql) {
  const [row] = await sql`
    SELECT
      COUNT(*)::int                                     AS total,
      COUNT(*) FILTER (WHERE status = 'rewarded')::int  AS rewarded,
      COUNT(*) FILTER (WHERE status = 'pending')::int   AS pending,
      COUNT(*) FILTER (WHERE status = 'expired')::int   AS expired
    FROM public.referrals
  `;
  return row;
}

export function topReferrers(sql) {
  return sql`
    SELECT
      r.referrer_id, au.email, p.username,
      COUNT(*)::int                                    AS total,
      COUNT(*) FILTER (WHERE r.status = 'rewarded')::int AS rewarded,
      COUNT(*) FILTER (WHERE r.status = 'pending')::int  AS pending,
      COUNT(*) FILTER (WHERE r.status = 'expired')::int  AS expired
    FROM public.referrals r
    LEFT JOIN auth.users au ON au.id = r.referrer_id
    LEFT JOIN public.profile p ON p.id = r.referrer_id
    GROUP BY r.referrer_id, au.email, p.username
    ORDER BY rewarded DESC, total DESC
    LIMIT 100
  `;
}

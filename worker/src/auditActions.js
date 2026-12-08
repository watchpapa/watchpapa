// The one registry of audit_events.action values. The admin audit-log UI
// fetches this (GET /api/admin/audit-log/actions) for its filter and colours,
// and the audit-log route validates the `action` filter against it, so adding
// an action means adding it here — in exactly one place.
//
// `source`: worker (auditLog middleware), db (SECURITY DEFINER triggers,
// migration 044), auth (Supabase auth.audit_log_entries, read-only tab).

export const ACTION_GROUPS = [
  { key: "account", label: "Account & profile", color: "brand" },
  { key: "privacy", label: "Privacy & content", color: "info" },
  { key: "social", label: "Social", color: "accent" },
  { key: "ratings", label: "Ratings & watch log", color: "neutral" },
  { key: "lists", label: "Watchlists & follows", color: "neutral" },
  { key: "rewards", label: "Referrals & rewards", color: "success" },
  { key: "import", label: "Import", color: "info" },
  { key: "admin", label: "Admin", color: "danger" },
  { key: "content", label: "Announcements", color: "warning" },
];

// One helper per place that writes the row (see `source` above).
const fromDb = (action, group, label) => ({
  action,
  group,
  label,
  source: "db",
});
const fromWorker = (action, group, label) => ({
  action,
  group,
  label,
  source: "worker",
});

export const AUDIT_ACTIONS = [
  // Account & profile (db: audit_profile_change / audit_profile_delete)
  fromDb("username_changed", "account", "Username changed"),
  fromDb("dob_set", "account", "Date of birth set"),
  fromDb("avatar_changed", "account", "Avatar changed"),
  fromDb("bio_changed", "account", "Bio changed"),
  fromDb("banner_changed", "account", "Profile banner changed"),
  fromDb("marketing_opt_in_changed", "account", "Marketing opt-in changed"),
  fromDb("role_changed", "account", "Role changed"),
  fromDb("account_deleted", "account", "Account deleted"),
  // Privacy & content settings
  fromDb("privacy_changed", "privacy", "Private account toggled"),
  fromDb("profile_share_toggled", "privacy", "Profile sharing toggled"),
  fromDb("adult_content_toggled", "privacy", "Adult content toggled"),
  fromDb("adult_tab_toggled", "privacy", "Adult tab toggled"),
  fromDb("nsfw_blur_toggled", "privacy", "NSFW blur toggled"),
  fromDb("locale_changed", "privacy", "Language / region changed"),
  fromDb(
    "watch_settings_changed",
    "privacy",
    "Watch regions / services changed",
  ),
  fromDb("home_rows_changed", "privacy", "Home rows changed"),
  fromDb(
    "bottom_tab_preference_changed",
    "privacy",
    "Bottom tab bar preference changed",
  ),
  // Social
  fromDb("observe_requested", "social", "Observe requested"),
  fromDb("observe_accepted", "social", "Observe accepted"),
  fromDb("observe_removed", "social", "Observe removed / declined"),
  fromDb("user_blocked", "social", "User blocked"),
  fromDb("user_unblocked", "social", "User unblocked"),
  fromDb("notifications_cleared", "social", "Notifications cleared"),
  fromDb("title_muted", "social", "Title muted in notifications"),
  fromDb("title_unmuted", "social", "Title unmuted in notifications"),
  fromDb("show_stopped", "social", "Stopped watching a show"),
  fromDb("show_resumed", "social", "Show back in Continue watching"),
  fromDb(
    "notification_settings_changed",
    "social",
    "Notification settings changed",
  ),
  fromDb("ea_banner_dismissed", "social", "Early-adopter banner dismissed"),
  // Ratings & watch log
  fromDb("rating_set", "ratings", "Rating set"),
  fromDb("rating_changed", "ratings", "Rating changed"),
  fromDb("rating_cleared", "ratings", "Rating cleared"),
  fromDb("rating_history_removed", "ratings", "Rating history entry removed"),
  fromDb("watch_logged", "ratings", "Watch logged"),
  fromDb("watch_updated", "ratings", "Watch dates changed"),
  fromDb("watch_removed", "ratings", "Watch entry removed"),
  // Watchlists, favourites, follows
  fromDb("watchlist_created", "lists", "Watchlist created"),
  fromDb("watchlist_renamed", "lists", "Watchlist renamed"),
  fromDb("watchlist_deleted", "lists", "Watchlist deleted"),
  fromDb("watchlist_item_added", "lists", "Added to watchlist"),
  fromDb("watchlist_item_removed", "lists", "Removed from watchlist"),
  fromDb("favourite_set", "lists", "Favourite set"),
  fromDb("favourite_cleared", "lists", "Favourite cleared"),
  fromDb("follow_movie", "lists", "Movie followed"),
  fromDb("unfollow_movie", "lists", "Movie unfollowed"),
  fromDb("follow_show", "lists", "Show followed"),
  fromDb("unfollow_show", "lists", "Show unfollowed"),
  // Referrals & rewards (worker)
  fromWorker("referral", "rewards", "Referral code used"),
  fromWorker("rewards", "rewards", "Reward code claimed"),
  // Import (worker)
  fromWorker("import_job_created", "import", "Import started"),
  fromWorker("import_committed", "import", "Import committed"),
  // Admin (worker)
  fromWorker("admin_role_set", "admin", "Admin: role set"),
  fromWorker("admin_tier_granted", "admin", "Admin: tier granted"),
  fromWorker("admin_tier_set", "admin", "Admin: tier set"),
  fromWorker("admin_tier_reward", "admin", "Admin: tier reward issued"),
  fromWorker("reward_code_generated", "admin", "Admin: codes generated"),
  fromWorker("reward_code_created", "admin", "Admin: code created"),
  fromWorker("reward_code_toggled", "admin", "Admin: code enabled/disabled"),
  fromWorker("reward_code_updated", "admin", "Admin: code edited"),
  fromWorker("reward_code_deleted", "admin", "Admin: code deleted"),
  fromWorker("reward_code_bulk", "admin", "Admin: bulk code action"),
  // Announcements (worker, editor+)
  fromWorker("announcement_created", "content", "Announcement created"),
  fromWorker("announcement_edited", "content", "Announcement edited"),
  fromWorker("announcement_archived", "content", "Announcement archived"),
  fromWorker("announcement_restored", "content", "Announcement restored"),
  fromWorker("announcement_deleted", "content", "Announcement deleted"),
];

export const ACTION_SET = new Set(AUDIT_ACTIONS.map((a) => a.action));
export const SOURCES = ["worker", "db", "auth"];

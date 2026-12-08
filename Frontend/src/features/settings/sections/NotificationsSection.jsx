import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../../../lib/supabase.js";
import SettingsSection from "../../../components/settings/SettingsSection.jsx";
import SettingsRow from "../../../components/settings/SettingsRow.jsx";
import Switch from "../../../components/ui/Switch.jsx";
import Button from "../../../components/ui/Button.jsx";
import { useContentBatch } from "../../content/hooks/useContentBatch.js";
import { unmuteTitle } from "../../notifications/lib/mutes.js";

const SWITCHES = [
  { column: "setting_notify_episodes", label: "New episodes", hint: "Shows you watch, follow or have on a list. If you fall more than two episodes behind, only new seasons." },
  { column: "setting_notify_movies", label: "Movie releases", hint: "Movies you follow or have on a list, in cinemas and digitally in your country." },
  { column: "setting_notify_streaming", label: "Arrivals on your services", hint: "Titles you follow or have listed, once you can watch, rent or buy them on a service you chose under Streaming (Pro and above)." },
];

async function readSettings(uid) {
  const [profile, muted] = await Promise.all([
    supabase.from("profile").select(SWITCHES.map((entry) => entry.column).join(", ")).eq("id", uid).single(),
    supabase.from("notification_mute").select("media_type, tmdb_id").eq("profile_id", uid).order("created_at", { ascending: false }),
  ]);
  if (profile.error || muted.error) throw profile.error ?? muted.error;
  return { switches: profile.data, muted: muted.data };
}

export default function NotificationsSection({ uid }) {
  const [settings, setSettings] = useState(null);
  const { hash } = useLocation();

  // The notifications page links straight here.
  useEffect(() => {
    if (hash === "#notifications") document.getElementById("notifications")?.scrollIntoView();
  }, [hash, settings]);

  useEffect(() => {
    if (!uid) return undefined;
    let cancelled = false;
    readSettings(uid).then((found) => !cancelled && setSettings(found), () => {});
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const muted = settings?.muted ?? [];
  const { cards, cardKey } = useContentBatch(muted.map((row) => ({ type: row.media_type, id: row.tmdb_id })));

  const toggle = async (column, value) => {
    setSettings((current) => ({ ...current, switches: { ...current.switches, [column]: value } }));
    const { error } = await supabase.from("profile").update({ [column]: value, updated_at: new Date().toISOString() }).eq("id", uid);
    if (error) setSettings((current) => ({ ...current, switches: { ...current.switches, [column]: !value } }));
  };

  const unmute = async (row) => {
    const { error } = await unmuteTitle(uid, row);
    if (!error) setSettings((current) => ({ ...current, muted: current.muted.filter((entry) => entry !== row) }));
  };

  return (
    <SettingsSection id="notifications" title="Notifications" description="They arrive together, each morning at 8:00 your time, under the bell.">
      {SWITCHES.map(({ column, label, hint }) => (
        <SettingsRow key={column} label={label} hint={hint} htmlFor={column}>
          <Switch id={column} checked={settings?.switches[column] ?? true} onChange={(value) => toggle(column, value)} disabled={!settings} label={label} />
        </SettingsRow>
      ))}
      <SettingsRow label="Muted titles" stack={muted.length > 0}>
        {muted.length === 0 ? (
          <span className="text-sm text-text-faint">None. Mute a title from its notification.</span>
        ) : (
          <ul className="w-full divide-y divide-border border-t border-border">
            {muted.map((row) => {
              const title = cards[cardKey({ type: row.media_type, id: row.tmdb_id })]?.title ?? "…";
              return (
                <li key={`${row.media_type}:${row.tmdb_id}`} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-sm text-text">{title}</span>
                  <Button variant="outline" size="xs" onClick={() => unmute(row)} aria-label={`Unmute ${title}`}>Unmute</Button>
                </li>
              );
            })}
          </ul>
        )}
      </SettingsRow>
    </SettingsSection>
  );
}

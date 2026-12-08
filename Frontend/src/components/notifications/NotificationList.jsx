import { useState } from "react";
import { Link } from "react-router-dom";
import { notificationContent } from "../../features/notifications/lib/notificationContent.js";
import { useNotificationWords } from "../../features/notifications/hooks/useNotificationWords.js";
import { groupByDay } from "../../lib/notificationFeed.js";
import { localDay } from "../../lib/watchActivity.js";
import { JUSTWATCH_ATTRIBUTION_URL } from "../../lib/constants.js";
import { cn } from "../../lib/cn.js";
import PosterThumb from "../home/PosterThumb.jsx";
import Avatar from "../ui/Avatar.jsx";
import Badge from "../ui/Badge.jsx";
import Button from "../ui/Button.jsx";

function Picture({ item, words, icon: Icon, isCompact }) {
  const width = isCompact ? "w-9" : "w-11";
  if (item.media_type) return <PosterThumb posterPath={words.posterPath} nsfw={words.nsfw} size="w92" className={cn("aspect-[2/3]", width)} />;
  return (
    <span className={cn("flex shrink-0 justify-center text-text-link", width)}>
      {Icon ? <Icon size={20} /> : <Avatar username={item.actor_username} />}
    </span>
  );
}

function Row({ item, words, isCompact, onOpen, onMute }) {
  const { headline, context, to, icon } = notificationContent(item, words);
  const isUnread = !item.read_at;
  return (
    <li className="flex items-center gap-3 border-b border-border">
      <Link to={to} onClick={onOpen} className="group flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5">
        <Picture item={item} words={words} icon={icon} isCompact={isCompact} />
        <span className="min-w-0 flex-1">
          <span className={cn("block underline-offset-4 group-hover:underline", isCompact && "text-sm", isUnread ? "font-bold text-white" : "text-text")}>{headline}</span>
          {context && <span className={cn("block text-text-muted", isCompact ? "text-xs" : "text-sm")}>{context}</span>}
        </span>
        {isUnread && <Badge size="xs">New</Badge>}
      </Link>
      {onMute && item.media_type && (
        <Button variant="ghost" size="xs" onClick={() => onMute(item)} aria-label={`Mute ${words.title}`}>Mute</Button>
      )}
    </li>
  );
}

// Notifications under the day they arrived. `onMute` adds a button to mute the
// title of a notice; `isCompact` is the bell's popover.
export default function NotificationList({ items, isCompact = false, onOpen, onMute }) {
  const wordsOf = useNotificationWords(items);
  const [today] = useState(() => localDay(Date.now()));
  const namesAService = items.some((item) => item.detail?.providerIds?.length);

  return (
    <div>
      {groupByDay(items, today).map((group) => (
        <section key={group.day} className="mt-4 first:mt-0">
          <h3 className="border-b-2 border-ink pb-1 text-sm font-extrabold text-white">{group.label}</h3>
          <ul>
            {group.items.map((item) => (
              <Row key={item.id} item={item} words={wordsOf(item)} isCompact={isCompact} onOpen={onOpen} onMute={onMute} />
            ))}
          </ul>
        </section>
      ))}
      {namesAService && (
        <p className="mt-2 text-xs text-text-faint">
          Where to watch data by{" "}
          <a href={JUSTWATCH_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-white">JustWatch</a>.
        </p>
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";
import RichTextEditor from "../../components/ui/RichTextEditor.jsx";
import "../../components/ui/RichTextEditor.css";
import { useAnnouncements } from "../../features/announcements/hooks/useAnnouncements.js";
import { useCurrentUser } from "../../features/profile/CurrentUserContext.jsx";
import PageContainer from "../../components/ui/PageContainer.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import Button from "../../components/ui/Button.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import ErrorNote from "../../components/ui/ErrorNote.jsx";
import { Skeleton, SkeletonLines } from "../../components/ui/Skeleton.jsx";
import { PlusIcon } from "../../components/icons/index.jsx";

function formatDate(iso) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function PostCard({ post, canPost, onEdit, onArchive }) {
  const [archiving, setArchiving] = useState(false);

  const handleArchive = async () => {
    setArchiving(true);
    await onArchive(post.id, true);
    setArchiving(false);
  };

  return (
    <article className="rounded-2xl border border-border bg-surface overflow-hidden">
      {post.image_url && (
        <img
          src={post.image_url}
          alt=""
          className="w-full max-h-64 object-cover"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
      )}
      <div className="p-5 sm:p-6">
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold first-letter:capitalize text-text-faint">
            watchpapa &mdash; {formatDate(post.created_at)}
          </p>
          {canPost && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => onEdit(post)}
                className="text-[11px] font-semibold text-text-faint transition hover:text-text-dim"
              >
                Edit
              </button>
              <button
                onClick={handleArchive}
                disabled={archiving}
                className="text-[11px] font-semibold text-text-faint transition hover:text-amber-400 disabled:opacity-50"
              >
                {archiving ? "…" : "Archive"}
              </button>
            </div>
          )}
        </div>
        <h2 className="mb-4 text-[20px] font-extrabold leading-snug text-white sm:text-[22px]">
          {post.title}
        </h2>
        <div
          className="prose-content text-[14px]"
          dangerouslySetInnerHTML={{ __html: post.body }}
        />
      </div>
    </article>
  );
}

function PostModal({ post, onClose, onSaved }) {
  const { createAnnouncement, updateAnnouncement } = useAnnouncements();
  const isEdit = Boolean(post);

  const [form, setForm] = useState({
    title: post?.title ?? "",
    body: post?.body ?? "",
    image_url: post?.image_url ?? "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.body.trim()) {
      setError("Title and body are required.");
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        image_url: form.image_url.trim() || null,
      };
      if (isEdit) {
        await updateAnnouncement(post.id, payload);
      } else {
        await createAnnouncement(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    }
    setIsSubmitting(false);
  };

  return (
    <div
      className="fixed inset-0 z-[9500] flex flex-col bg-surface"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-modal-title"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border/50 bg-surface px-4 py-3 sm:px-6 sm:py-4">
        <h2 id="post-modal-title" className="text-lg font-extrabold text-white sm:text-xl">
          {isEdit ? "Edit post" : "New post"}
        </h2>
        <button type="button" onClick={onClose} className="text-text-faint transition hover:text-white" aria-label="Close">
          ✕
        </button>
      </div>

      <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <label className="flex shrink-0 flex-col gap-1">
            <span className="text-[11px] font-semibold first-letter:capitalize text-text-faint">Title *</span>
            <input
              autoFocus
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="What's new?"
              className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-white placeholder-text-faint outline-none focus:border-border-hover"
            />
          </label>

          <div className="flex min-h-0 flex-1 flex-col gap-1">
            <span className="shrink-0 text-[11px] font-semibold first-letter:capitalize text-text-faint">Body *</span>
            <RichTextEditor
              fill
              value={form.body}
              onChange={(v) => set("body", v)}
              placeholder="Describe the update…"
            />
          </div>

          <label className="flex shrink-0 flex-col gap-1">
            <span className="text-[11px] font-semibold first-letter:capitalize text-text-faint">
              Image URL <span className="normal-case text-text-faint">(optional)</span>
            </span>
            <input
              value={form.image_url}
              onChange={(e) => set("image_url", e.target.value)}
              placeholder="https://..."
              type="url"
              className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-white placeholder-text-faint outline-none focus:border-border-hover"
            />
          </label>

          {error && <p className="shrink-0 text-[13px] font-semibold text-pink-300">{error}</p>}
        </div>

        <div className="flex shrink-0 justify-end gap-3 border-t border-border/50 bg-surface px-4 py-3 sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-sm font-semibold text-text-dim transition hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl border border-border-strong bg-surface-2 px-5 py-2 text-sm font-extrabold text-text-dim transition hover:text-text-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Saving..." : isEdit ? "Save changes" : "Publish"}
            </button>
        </div>
      </form>
    </div>
  );
}

function UpdatesPage({ session }) {
  const { announcements, isLoading, error, fetchAnnouncements, archiveAnnouncement } = useAnnouncements();
  const { isEditor: canPost } = useCurrentUser();
  const [editingPost, setEditingPost] = useState(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => { fetchAnnouncements(); }, [fetchAnnouncements]);

  const openCreate = () => { setEditingPost(null); setShowModal(true); };
  const openEdit = (post) => { setEditingPost(post); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditingPost(null); };

  const handleArchive = async (id, archived) => {
    await archiveAnnouncement(id, archived);
    fetchAnnouncements();
  };

  return (
    <AppLayout session={session} breadcrumbs={[{ label: "Updates" }]}>
      <PageHead
        title="Updates"
        description="Latest news, features, and announcements from the watchpapa team."
        path="/updates"
      />
      <PageContainer width="reading">
        <PageHeader title="Updates" subtitle="News and new features from watchpapa." actions={canPost && <Button size="sm" icon={PlusIcon} onClick={openCreate}>New post</Button>} />

        {isLoading && <div className="space-y-5">
          {[1, 2].map((i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6" aria-hidden>
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-6 w-2/3" />
              <SkeletonLines lines={4} />
            </div>
          ))}
        </div>}
        {error && <ErrorNote>{error}</ErrorNote>}
        {!isLoading && !error && announcements.length === 0 && <EmptyState title="No updates yet" description="Check back soon." />}

        <div className="space-y-5">
          {announcements.map((post) => (
            <PostCard key={post.id} post={post} canPost={canPost} onEdit={openEdit} onArchive={handleArchive} />
          ))}
        </div>
      </PageContainer>

      {showModal && (
        <PostModal
          post={editingPost}
          onClose={closeModal}
          onSaved={fetchAnnouncements}
        />
      )}
    </AppLayout>
  );
}

export default UpdatesPage;

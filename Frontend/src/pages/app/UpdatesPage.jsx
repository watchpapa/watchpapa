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
    <article className="border-b-2 border-ink py-8 first:pt-0 last:border-b-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm text-text-muted">{formatDate(post.created_at)}</p>
        {canPost && (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={() => onEdit(post)}>Edit</Button>
            <Button variant="ghost" size="xs" onClick={handleArchive} loading={archiving}>Archive</Button>
          </div>
        )}
      </div>
      <h2 className="mb-4 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">{post.title}</h2>
      {post.image_url && (
        <img
          src={post.image_url}
          alt=""
          className="mb-4 max-h-72 w-full rounded-sm object-cover"
          onError={(e) => { e.currentTarget.style.display = "none"; }}
        />
      )}
      <div className="prose-content text-[15px]" dangerouslySetInnerHTML={{ __html: post.body }} />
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
            <span className="text-xs font-semibold text-white">Title *</span>
            <input
              autoFocus
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="What's new?"
              className="rounded-sm border border-field bg-surface-2 px-3 py-2 text-sm text-white placeholder:text-text-faint"
            />
          </label>

          <div className="flex min-h-0 flex-1 flex-col gap-1">
            <span className="shrink-0 text-xs font-semibold text-white">Body *</span>
            <RichTextEditor
              fill
              value={form.body}
              onChange={(v) => set("body", v)}
              placeholder="Describe the update…"
            />
          </div>

          <label className="flex shrink-0 flex-col gap-1">
            <span className="text-xs font-semibold text-white">
              Image URL <span className="normal-case text-text-faint">(optional)</span>
            </span>
            <input
              value={form.image_url}
              onChange={(e) => set("image_url", e.target.value)}
              placeholder="https://..."
              type="url"
              className="rounded-sm border border-field bg-surface-2 px-3 py-2 text-sm text-white placeholder:text-text-faint"
            />
          </label>

          {error && <p className="shrink-0 text-sm font-semibold text-red-300">{error}</p>}
        </div>

        <div className="flex shrink-0 justify-end gap-3 border-t border-border/50 bg-surface px-4 py-3 sm:px-6 sm:py-4">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={isSubmitting}>{isEdit ? "Save changes" : "Publish"}</Button>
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
        <PageHeader title="Updates" subtitle="News and new features from watchpapa." size="lg" ruled actions={canPost && <Button size="sm" icon={PlusIcon} onClick={openCreate}>New post</Button>} />

        {isLoading && [1, 2].map((i) => (
          <div key={i} className="mb-8 space-y-3" aria-hidden>
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-6 w-2/3" />
            <SkeletonLines lines={4} />
          </div>
        ))}
        {error && <ErrorNote>{error}</ErrorNote>}
        {!isLoading && !error && announcements.length === 0 && <EmptyState title="No updates yet" description="Check back soon." />}

        <div>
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

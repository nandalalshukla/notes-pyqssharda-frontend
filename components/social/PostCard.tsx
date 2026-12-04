"use client";

import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import { useSocialStore } from "@/stores/social/social.store";
import useAuthStore from "@/stores/user/authStore";
import { useRouter } from "next/navigation";
import { Post } from "@/lib/api/social/social.api";
import {
  FiHeart,
  FiMessageCircle,
  FiShare2,
  FiMoreVertical,
  FiEdit2,
  FiTrash2,
  FiUserPlus,
  FiUserMinus,
  FiFlag,
  FiEyeOff,
  FiCheckCircle,
  FiRotateCcw,
  FiPlay,
} from "react-icons/fi";
import { FaHeart } from "react-icons/fa";
import toast from "react-hot-toast";
import Image from "next/image";
import { Menu, Transition } from "@headlessui/react";
import { Fragment } from "react";
import VerifiedBadge from "./VerifiedBadge";
import LostFoundDetails from "./LostFoundDetails";
import PostModerationBanner from "./PostModerationBanner";
import { usePostHoverHighlight } from "./PostHoverList";
import { resolvePostTypeMeta } from "./postMeta";
import { Avatar, Badge } from "@/components/ui";
import MentionText from "./MentionText";
import { getLoginUrl } from "@/lib/authRedirect";
import { getPostMediaType, type PostMediaItem } from "@/lib/utils/postMedia";

// Interaction-only modals: only needed after a click, so keep them out of
// PostCard's (list-rendered) initial bundle.
const CommentsModal = dynamic(() => import("./CommentsModal"));
const EditPostModal = dynamic(() => import("./EditPostModal"));
const LikesModal = dynamic(() => import("./LikesModal"));
const ReportModal = dynamic(() => import("./ReportModal"));
const ShareModal = dynamic(() => import("./ShareModal"));
const PostMediaViewer = dynamic(() => import("./PostMediaViewer"));
const ConfirmationDialog = dynamic(
  () => import("@/components/shared/ConfirmationDialog"),
);

const formatLikeCount = (count: number) =>
  count > 1000 ? `${(count / 1000).toFixed(1)}K` : count;

function AnimatedLikeCount({ count }: { count: number }) {
  const previousCount = useRef(count);
  const [display, setDisplay] = useState({
    value: count,
    key: 0,
    direction: "up" as "up" | "down",
    isAnimating: false,
  });

  useEffect(() => {
    if (count === previousCount.current) return;

    const direction = count >= previousCount.current ? "up" : "down";
    previousCount.current = count;
    setDisplay((current) => ({
      value: count,
      key: current.key + 1,
      direction,
      isAnimating: true,
    }));

    const timeoutId = window.setTimeout(() => {
      setDisplay((current) => ({ ...current, isAnimating: false }));
    }, 220);

    return () => window.clearTimeout(timeoutId);
  }, [count]);

  return (
    <span className="inline-flex h-[1.25em] items-center overflow-hidden align-bottom">
      <span
        key={display.key}
        className={`block leading-none ${
          display.isAnimating
            ? `like-count-scroll-${display.direction}`
            : ""
        }`}
      >
        {formatLikeCount(display.value)}
      </span>
    </span>
  );
}

interface PostCardProps {
  post: Post;
  className?: string;
  style?: React.CSSProperties;
  onHoverStart?: (element: HTMLDivElement) => void;
}

export default function PostCard({
  post,
  className = "",
  style,
  onHoverStart,
}: PostCardProps) {
  const router = useRouter();
  const contextHoverStart = usePostHoverHighlight();
  const notifyPostHover = onHoverStart ?? contextHoverStart;
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.authInitialized);
  const authLoading = useAuthStore((s) => s.authLoading);
  const togglePostLike = useSocialStore((s) => s.togglePostLike);
  const removePost = useSocialStore((s) => s.removePost);
  const setLostFoundStatus = useSocialStore((s) => s.setLostFoundStatus);
  const toggleUserFollow = useSocialStore((s) => s.toggleUserFollow);
  const followStats = useSocialStore((s) => s.followStats);
  const feed = useSocialStore((s) => s.feed);
  const userPosts = useSocialStore((s) => s.userPosts);

  const [showComments, setShowComments] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [isUpdatingLostFound, setIsUpdatingLostFound] = useState(false);
  const [showLikesModal, setShowLikesModal] = useState(false);
  // Mounted on first use (so its code isn't loaded for every card in the
  // feed) and then kept mounted so closing it can animate out.
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareMounted, setShareMounted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [selectedMediaIndex, setSelectedMediaIndex] = useState<number | null>(null);
  const viewableMedia = useMemo<PostMediaItem[]>(
    () => (post.files ?? []).flatMap((src, fileIndex) => {
      const type = getPostMediaType(src);
      return type === "file" ? [] : [{ src, type, fileIndex }];
    }),
    [post.files],
  );
  const [reportModal, setReportModal] = useState({
    isOpen: false,
    targetType: "post" as "post" | "comment" | "user",
    targetId: "",
    targetOwner: "",
  });

  const getAuthorFollowStatus = useCallback((sourcePost: Post) => {
    return typeof sourcePost.author === "object"
      ? sourcePost.author?.isFollowedByCurrentUser
      : undefined;
  }, []);

  // Initialize isFollowingLocal - will be synced with store
  const [isFollowingLocal, setIsFollowingLocal] = useState(() => {
    // Try to get initial value from store
    const initialAuthorId =
      typeof (post.author as unknown) === "string"
        ? (post.author as unknown as string)
        : (post.author as { _id?: string })?._id;

    if (initialAuthorId) {
      return (
        followStats.get(initialAuthorId)?.isFollowedByCurrentUser ??
        getAuthorFollowStatus(post) ??
        false
      );
    }
    return getAuthorFollowStatus(post) ?? false;
  });

  // Get the current post from feed to ensure state is in sync with store
  const currentPost = useMemo(() => {
    return (
      feed.find((p) => p._id === post._id) ||
      Array.from(userPosts.values())
        .flat()
        .find((p) => p._id === post._id) ||
      post
    );
  }, [feed, post, userPosts]);

  // Consistently extract authorId - single source of truth
  const authorId = useMemo(() => {
    return typeof (currentPost.author as unknown) === "string"
      ? (currentPost.author as unknown as string)
      : (currentPost.author as { _id?: string })?._id;
  }, [currentPost.author]);

  const isAuthor =
    user?._id && authorId ? String(user._id) === String(authorId) : false;
  const currentAuthorFollowStatus = getAuthorFollowStatus(currentPost);
  const isFollowing =
    (authorId
      ? followStats.get(authorId)?.isFollowedByCurrentUser
      : undefined) ??
    currentAuthorFollowStatus ??
    isFollowingLocal;

  const likeCount = currentPost.likes || 0;
  const isLiked = currentPost.likedByCurrentUser || false;
  const authorImage =
    (currentPost.author as { profilePic?: { url?: string }; avatar?: string })
      ?.profilePic?.url ||
    (currentPost.author as { avatar?: string })?.avatar ||
    "";
  const authorRole =
    (currentPost.author as { role?: string } | undefined)?.role ?? undefined;
  const typeMeta = resolvePostTypeMeta(currentPost.type);

  // An anonymous post that the *viewer* wrote still arrives with the real
  // author attached (that's how edit/delete stay available to them), so
  // "should this card hide the identity" is `isAnonymous && !isAuthor` —
  // not `isAnonymous` on its own.
  const isAnonymousPost = Boolean(currentPost.isAnonymous);
  const hideAuthorIdentity = isAnonymousPost && !isAuthor;
  // Every affordance that would take a reader to the author — the profile
  // link, the hover card, follow, "Report User" — has to be off when the
  // identity is hidden, and there's no id to hang them off anyway.
  const canOpenAuthorProfile = Boolean(authorId) && !hideAuthorIdentity;
  const authorDisplayName = hideAuthorIdentity
    ? "Anonymous"
    : (currentPost.author as { username?: string })?.username;

  const lostFound = currentPost.lostFound ?? null;
  const isLostFoundPost = currentPost.type === "lost_found" && !!lostFound;
  const isLostFoundResolved = lostFound?.status === "resolved";

  // An unapproved post is only ever served to its own author, so a status
  // other than "approved" here means this is the author's own card. It
  // isn't published, so nothing can like, comment on or share it yet —
  // the server rejects all three — and the card hides those controls
  // rather than offering buttons that would only produce an error.
  const moderationStatus = currentPost.moderationStatus ?? "approved";
  const isAwaitingReview = moderationStatus !== "approved";

  const handleLike = useCallback(() => {
    if (!user) {
      toast.error("Please login to like posts");
      router.push(getLoginUrl());
      return;
    }

    // No in-flight guard and nothing awaited: the store updates the heart
    // synchronously and coalesces the write, so tapping twice quickly has
    // to be allowed through — that's the whole point. Guarding on a
    // pending request was what swallowed the second tap.
    //
    // No success toast either: a toast per tap is noise when the gesture is
    // "like, actually no, unlike". Failures still surface, via the store.
    togglePostLike(post._id);
  }, [post._id, user, togglePostLike, router]);

  const handleComment = useCallback(() => {
    setShowComments(true);
  }, []);

  const handleDelete = useCallback(async () => {
    setIsDeleting(true);
    try {
      await removePost(post._id);
      setShowDeleteDialog(false);
      toast.success("Post deleted successfully");
    } catch (error) {
      console.error("Failed to delete post", error);
      toast.error("Failed to delete post");
    } finally {
      setIsDeleting(false);
    }
  }, [post._id, removePost]);

  const handleShare = useCallback(() => {
    setShareMounted(true);
    setShowShareModal(true);
  }, []);

  const handleViewProfile = useCallback(() => {
    if (canOpenAuthorProfile && authorId) {
      router.push(`/profile/${authorId}`);
    }
  }, [authorId, canOpenAuthorProfile, router]);

  const openReportModal = useCallback(
    (targetType: "post" | "comment" | "user", targetId: string) => {
      if (!user) {
        toast.error("Please login to report content");
        router.push(getLoginUrl());
        return;
      }

      // An anonymous post has no author id on the client — but it must
      // still be reportable, so only a *user* report needs one. The
      // backend resolves the real owner from the target itself, and
      // `targetOwner` is used here purely for the "you can't report your
      // own content" check inside the modal.
      if (isAuthor || (targetType === "user" && !authorId)) return;

      setReportModal({
        isOpen: true,
        targetType,
        targetId,
        targetOwner: targetType === "user" ? targetId : (authorId ?? ""),
      });
    },
    [authorId, isAuthor, router, user],
  );

  const handleFollow = useCallback(async () => {
    if (!user) {
      toast.error("Please login to follow users");
      router.push(getLoginUrl());
      return;
    }

    if (isAuthor || !authorId || hideAuthorIdentity || isFollowLoading) return;

    setIsFollowLoading(true);
    const previousFollowingState = isFollowing;

    try {
      // Optimistically update UI
      setIsFollowingLocal(!isFollowing);

      await toggleUserFollow(authorId || "", isFollowing);
      toast.success(isFollowing ? "User unfollowed" : "User followed!");
    } catch (error: unknown) {
      // Revert on error
      setIsFollowingLocal(previousFollowingState);
      console.error("Failed to update follow status", error);
      toast.error("Failed to update follow status");
    } finally {
      setIsFollowLoading(false);
    }
  }, [
    user,
    isAuthor,
    isFollowing,
    toggleUserFollow,
    authorId,
    hideAuthorIdentity,
    isFollowLoading,
    router,
  ]);

  const handleToggleLostFoundStatus = useCallback(async () => {
    if (!lostFound || isUpdatingLostFound) return;

    const nextStatus = lostFound.status === "resolved" ? "open" : "resolved";
    setIsUpdatingLostFound(true);
    try {
      await setLostFoundStatus(post._id, nextStatus);
      toast.success(
        nextStatus === "resolved"
          ? "Marked as resolved"
          : "Back on the lost & found board",
      );
    } catch (error) {
      console.error("Failed to update lost & found status", error);
      toast.error("Failed to update status");
    } finally {
      setIsUpdatingLostFound(false);
    }
  }, [lostFound, isUpdatingLostFound, post._id, setLostFoundStatus]);

  const formatDate = (date: string) => {
    const now = new Date();
    const postDate = new Date(date);
    const diffMs = now.getTime() - postDate.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return postDate.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  return (
    <>
      {/* Lift the card above its siblings while the menu is visible, including its exit transition. */}
      <div
        ref={cardRef}
        style={style}
        onMouseEnter={(event) => notifyPostHover?.(event.currentTarget)}
        onFocusCapture={() => {
          if (cardRef.current) notifyPostHover?.(cardRef.current);
        }}
        className={`group/post relative z-10 isolate has-[[role=menu]]:z-[11] rounded-xl bg-transparent p-3 sm:px-4 sm:py-3 ${className}`}
      >
        {/* Keep post actions available without taking space from the content. */}
        <div className="absolute right-2 top-2 z-10">
          <Menu as="div" className="relative flex-shrink-0">
            <Menu.Button
              aria-label="Post actions"
              disabled={!authInitialized || authLoading}
              className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus:outline-none cursor-pointer disabled:cursor-wait"
            >
              <FiMoreVertical className="h-5 w-5" />
            </Menu.Button>
            <Transition
              as={Fragment}
              enter="transition ease-out duration-100"
              enterFrom="transform opacity-0 scale-95"
              enterTo="transform opacity-100 scale-100"
              leave="transition ease-in duration-75"
              leaveFrom="transform opacity-100 scale-100"
              leaveTo="transform opacity-0 scale-95"
            >
              <Menu.Items className="absolute right-0 z-20 mt-2 w-44 origin-top-right rounded-xl border border-border bg-card shadow-soft-lg focus:outline-none">
                <div className="py-1">
                  {isAuthor && isLostFoundPost && (
                    <Menu.Item>
                      {({ active }) => (
                        <button
                          onClick={handleToggleLostFoundStatus}
                          disabled={isUpdatingLostFound}
                          className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                            active ? "bg-success/10 text-success" : "text-foreground"
                          } ${isUpdatingLostFound ? "opacity-50" : ""}`}
                        >
                          {isLostFoundResolved ? (
                            <>
                              <FiRotateCcw size={16} />
                              Reopen
                            </>
                          ) : (
                            <>
                              <FiCheckCircle size={16} />
                              Mark as Resolved
                            </>
                          )}
                        </button>
                      )}
                    </Menu.Item>
                  )}
                  {!isAuthor && authorId && !hideAuthorIdentity && (
                    <Menu.Item>
                      {({ active }) => (
                        <button
                          onClick={handleFollow}
                          disabled={isFollowLoading}
                          className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-primary/10 text-primary"
                              : "text-foreground"
                          } ${isFollowLoading ? "opacity-50" : ""}`}
                        >
                          {isFollowing ? (
                            <>
                              <FiUserMinus size={16} />
                              Unfollow
                            </>
                          ) : (
                            <>
                              <FiUserPlus size={16} />
                              Follow
                            </>
                          )}
                        </button>
                      )}
                    </Menu.Item>
                  )}
                  {!isAuthor && (
                    <>
                      <Menu.Item>
                        {({ active }) => (
                          <button
                            onClick={() => openReportModal("post", post._id)}
                            className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-warning/10 text-warning"
                                : "text-foreground"
                            }`}
                          >
                            <FiFlag size={16} />
                            Report Post
                          </button>
                        )}
                      </Menu.Item>
                      {authorId && !hideAuthorIdentity && (
                        <Menu.Item>
                          {({ active }) => (
                            <button
                              onClick={() =>
                                openReportModal("user", authorId)
                              }
                              className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                                active
                                  ? "bg-warning/10 text-warning"
                                  : "text-foreground"
                              }`}
                            >
                              <FiFlag size={16} />
                              Report User
                            </button>
                          )}
                        </Menu.Item>
                      )}
                    </>
                  )}
                  {isAuthor && (
                    <>
                      <Menu.Item>
                        {({ active }) => (
                          <button
                            onClick={() => setShowEditModal(true)}
                            className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                              active
                                ? "bg-primary/10 text-primary"
                                : "text-foreground"
                            }`}
                          >
                            <FiEdit2 size={16} />
                            Edit Post
                          </button>
                        )}
                      </Menu.Item>
                      <Menu.Item>
                        {({ active }) => (
                          <button
                            onClick={() => setShowDeleteDialog(true)}
                            className={`flex w-full items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                              active ? "bg-destructive/10 text-destructive" : "text-destructive"
                            }`}
                          >
                            <FiTrash2 size={16} />
                            Delete Post
                          </button>
                        )}
                      </Menu.Item>
                    </>
                  )}
                </div>
              </Menu.Items>
            </Transition>
          </Menu>
        </div>

        <PostModerationBanner
          status={moderationStatus}
          rejectionReason={currentPost.rejectionReason}
          typeLabel={typeMeta.label}
        />

        {/* Lost & Found summary — the structured "what / where / when"
            block, above the free-text body a reader only gets to once the
            item itself has caught their eye. */}
        {isLostFoundPost && lostFound && (
          <div className="pr-8">
            <LostFoundDetails details={lostFound} />
          </div>
        )}

        {/* The author's own one-tap resolve control. Kept out on the card
            (as well as in the overflow menu) because closing an item out is
            the action this post type exists to end on. */}
        {isAuthor && isLostFoundPost && (
          <div className="mt-4">
            <button
              type="button"
              onClick={handleToggleLostFoundStatus}
              disabled={isUpdatingLostFound}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                isLostFoundResolved
                  ? "border-border bg-card text-muted-foreground hover:bg-secondary"
                  : "border-success/30 bg-success/10 text-success hover:bg-success/15"
              }`}
            >
              {isLostFoundResolved ? (
                <>
                  <FiRotateCcw size={16} />
                  Reopen this post
                </>
              ) : (
                <>
                  <FiCheckCircle size={16} />
                  {lostFound?.kind === "found"
                    ? "Returned to its owner"
                    : "I got it back"}
                </>
              )}
            </button>
          </div>
        )}

        {/* Media Gallery */}
        {post.files && post.files.length > 0 && (
          <div className="mt-4">
            <div
              className={`grid gap-2 rounded-xl overflow-hidden ${
                post.files.length === 1
                  ? "grid-cols-1"
                  : "grid-cols-2"
              }`}
            >
              {post.files.map((file, idx, files) => (
                <div
                  key={`${file}-${idx}`}
                  className={`relative flex items-center justify-center overflow-hidden rounded-lg bg-muted ${files.length > 1 && files.length % 2 !== 0 && idx === 0 ? "col-span-2" : ""}`}
                >
                  {getPostMediaType(file) === "image" ? (
                    <button
                      type="button"
                      aria-label={`Open photo ${idx + 1} in fullscreen`}
                      onClick={() => setSelectedMediaIndex(viewableMedia.findIndex((item) => item.fileIndex === idx))}
                      className="relative block w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <Image
                        src={file}
                        alt={`Post media ${idx + 1}`}
                        width={1200}
                        height={1200}
                        sizes="(max-width: 640px) 100vw, 640px"
                        className="h-auto max-h-[75vh] w-full object-contain"
                        priority={idx === 0}
                      />
                    </button>
                  ) : getPostMediaType(file) === "video" ? (
                    <button
                      type="button"
                      aria-label={`Open video ${idx + 1} in fullscreen`}
                      onClick={() => setSelectedMediaIndex(viewableMedia.findIndex((item) => item.fileIndex === idx))}
                      className="relative block w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    >
                      <video
                        src={file}
                        preload="metadata"
                        muted
                        playsInline
                        className="pointer-events-none h-auto max-h-[75vh] w-full object-contain"
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <span className="flex size-14 items-center justify-center rounded-full bg-black/60 text-white">
                          <FiPlay size={26} aria-hidden="true" />
                        </span>
                      </span>
                    </button>
                  ) : (
                    <a
                      href={file}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex aspect-square w-full items-center justify-center bg-gradient-to-br from-secondary to-secondary-hover transition-colors hover:opacity-80"
                    >
                      <span className="text-sm font-semibold text-foreground">
                        File
                      </span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Captions follow attached media so the image or video is the first
            thing readers see in posts that contain both. */}
        {post.content.trim().length > 0 && (
          <div className={post.files?.length ? "mt-4 pl-2 pr-8" : "pl-2 pr-8"}>
            <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-foreground">
              <MentionText
                text={post.content}
                mentions={post.mentions}
                mentionEveryone={post.mentionEveryone}
              />
            </p>
          </div>
        )}

        {/* Author, engagement and category metadata sit together at the foot
            of the post, leaving the content as the first thing people scan. */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3"
        >
          <div
            className="flex min-w-0 items-center gap-2.5"
          >
            <button
              type="button"
              onClick={handleViewProfile}
              disabled={!canOpenAuthorProfile}
              aria-label={canOpenAuthorProfile ? `View ${authorDisplayName}'s profile` : "Anonymous author"}
              className={`shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${canOpenAuthorProfile ? "cursor-pointer" : "cursor-default"}`}
            >
              {hideAuthorIdentity ? (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <FiEyeOff size={15} />
                </span>
              ) : (
                <Avatar src={authorImage} alt="" size="sm" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <button
                  type="button"
                  onClick={handleViewProfile}
                  disabled={!canOpenAuthorProfile}
                  className={`truncate text-sm font-semibold text-foreground ${canOpenAuthorProfile ? "cursor-pointer hover:underline" : "cursor-default"}`}
                >
                  {authorDisplayName}
                </button>
                {!hideAuthorIdentity && <VerifiedBadge role={authorRole} size={13} />}
                <span className="text-xs text-muted-foreground">
                  {formatDate(currentPost.createdAt)}
                </span>
                {isAnonymousPost && isAuthor && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <FiEyeOff size={11} />
                    Posted anonymously
                  </span>
                )}
              </div>
            </div>
          </div>

          {!isAwaitingReview && (
            <div className="flex items-center gap-4 text-sm font-small text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLike}
                  aria-label={isLiked ? "Unlike post" : "Like post"}
                  className="flex items-center p-1 transition-colors hover:text-destructive cursor-pointer"
                >
                  {isLiked ? (
                    <FaHeart size={17} className="text-destructive" />
                  ) : (
                    <FiHeart size={18} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowLikesModal(true)}
                  disabled={likeCount === 0}
                  className="text-foreground hover:text-destructive disabled:opacity-50 cursor-pointer"
                >
                  <AnimatedLikeCount count={likeCount} />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleComment}
                  aria-label="Open comments"
                  className="flex items-center transition-colors hover:text-primary cursor-pointer"
                >
                  <FiMessageCircle size={18} />
                </button>
                <button
                  type="button"
                  onClick={handleComment}
                  className="text-foreground transition-colors hover:text-primary cursor-pointer"
                >
                  {post.commentCount}
                </button>
              </div>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share post"
                className="flex items-center transition-colors hover:text-success cursor-pointer"
              >
                <FiShare2 size={17} />
              </button>
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Badge variant="default" className="rounded-sm px-2 py-0.5 dark:bg-gray-800 text-xs font-medium">
            {typeMeta.label}
          </Badge>
          {isLostFoundPost && lostFound && (
            <>
              <Badge variant="default" className="rounded-md px-2 py-0.5 text-xs font-medium">
                {lostFound.kind === "found" ? "Found" : "Lost"}
              </Badge>
              <Badge variant="default" className="rounded-md px-2 py-0.5 text-xs font-medium">
                {lostFound.category.replaceAll("_", " ")}
              </Badge>
              {isLostFoundResolved && (
                <Badge variant="default" className="rounded-md px-2 py-0.5 text-xs font-medium">
                  Resolved
                </Badge>
              )}
            </>
          )}
        </div>
      </div>

      {selectedMediaIndex !== null && (
        <PostMediaViewer
          items={viewableMedia}
          initialIndex={selectedMediaIndex}
          onClose={() => setSelectedMediaIndex(null)}
        />
      )}

      {/* Comments Modal */}
      <CommentsModal
        postId={post._id}
        isOpen={showComments}
        onClose={() => setShowComments(false)}
      />

      {/* Edit Modal */}
      {showEditModal && (
        <EditPostModal
          post={currentPost}
          onClose={() => setShowEditModal(false)}
        />
      )}

      <ReportModal
        isOpen={reportModal.isOpen}
        onClose={() => setReportModal((prev) => ({ ...prev, isOpen: false }))}
        targetType={reportModal.targetType}
        targetId={reportModal.targetId}
        targetOwner={reportModal.targetOwner}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmationDialog
        isOpen={showDeleteDialog}
        title="Delete Post?"
        message="This post will be permanently deleted. You cannot undo this action."
        confirmText="Delete"
        cancelText="Cancel"
        isDangerous={true}
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteDialog(false)}
      />

      {shareMounted && (
        <ShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          post={currentPost}
          // Anonymous posts are shared as anonymous — even by their own
          // author, since the link and its preview are public.
          authorName={
            isAnonymousPost ? "Anonymous" : authorDisplayName || "A student"
          }
        />
      )}

      <LikesModal
        postId={post._id}
        likeCount={likeCount}
        isOpen={showLikesModal}
        onClose={() => setShowLikesModal(false)}
      />
    </>
  );
}

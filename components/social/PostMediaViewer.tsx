"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Dialog, DialogPanel, DialogTitle } from "@headlessui/react";
import { FiChevronLeft, FiChevronRight, FiMaximize, FiMinimize, FiX } from "react-icons/fi";
import type { PostMediaItem } from "@/lib/utils/postMedia";

interface PostMediaViewerProps {
  items: PostMediaItem[];
  initialIndex: number;
  onClose: () => void;
}

const controlClass = "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

export default function PostMediaViewer({ items, initialIndex, onClose }: PostMediaViewerProps) {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const item = items[activeIndex];

  useEffect(() => {
    const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === panelRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  const navigate = (direction: number) => {
    setActiveIndex((index) => (index + direction + items.length) % items.length);
  };

  const close = () => {
    if (document.fullscreenElement === panelRef.current) {
      void document.exitFullscreen().catch(() => undefined);
    }
    onClose();
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === panelRef.current) {
        await document.exitFullscreen();
      } else {
        await panelRef.current?.requestFullscreen?.();
      }
    } catch {
      // The viewport-sized viewer also works when native fullscreen is unavailable.
    }
  };

  if (!item) return null;

  return (
    <Dialog open onClose={close} className="relative z-[60]">
      <div className="fixed inset-0 bg-black" aria-hidden="true" />
      <div className="fixed inset-0">
        <DialogPanel
          ref={panelRef}
          className="flex h-dvh w-full flex-col bg-black text-white"
          onKeyDown={(event) => {
            // Keep native video seeking and volume keyboard controls available.
            if (event.target instanceof HTMLVideoElement || items.length < 2) return;
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              navigate(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
            <DialogTitle className="text-sm font-medium" aria-live="polite">
              {item.type === "image" ? "Photo" : "Video"} {activeIndex + 1} of {items.length}
            </DialogTitle>
            <div className="flex items-center gap-2">
              <button type="button" onClick={toggleFullscreen} aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"} className={`${controlClass} hidden sm:flex`}>
                {isFullscreen ? <FiMinimize size={20} /> : <FiMaximize size={20} />}
              </button>
              <button type="button" data-autofocus onClick={close} aria-label="Close media viewer" className={controlClass}>
                <FiX size={24} />
              </button>
            </div>
          </header>

          <div
            className="relative min-h-0 flex-1"
            onTouchStart={(event) => {
              if (event.target instanceof HTMLVideoElement) return;
              const touch = event.touches[0];
              touchStart.current = { x: touch.clientX, y: touch.clientY };
            }}
            onTouchEnd={(event) => {
              const start = touchStart.current;
              touchStart.current = null;
              if (!start || items.length < 2) return;
              const touch = event.changedTouches[0];
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                navigate(dx < 0 ? 1 : -1);
              }
            }}
            onTouchCancel={() => { touchStart.current = null; }}
          >
            {failedSource === item.src ? (
              <div role="alert" className="flex h-full items-center justify-center px-6 text-center text-sm text-white/80">
                This {item.type === "image" ? "photo" : "video"} couldn&apos;t be loaded.
              </div>
            ) : item.type === "image" ? (
              <Image
                key={item.src}
                src={item.src}
                alt={`Post photo ${activeIndex + 1}`}
                fill
                sizes="100vw"
                unoptimized
                className="object-contain"
                onError={() => setFailedSource(item.src)}
              />
            ) : (
              <video
                key={item.src}
                src={item.src}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
                onError={() => setFailedSource(item.src)}
              />
            )}
          </div>

          <footer className="flex shrink-0 items-center justify-center gap-5 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {items.length > 1 ? (
              <>
                <button type="button" onClick={() => navigate(-1)} aria-label="Previous attachment" className={controlClass}>
                  <FiChevronLeft size={24} />
                </button>
                <span className="text-sm tabular-nums text-white/80">{activeIndex + 1} / {items.length}</span>
                <button type="button" onClick={() => navigate(1)} aria-label="Next attachment" className={controlClass}>
                  <FiChevronRight size={24} />
                </button>
              </>
            ) : <span className="text-xs text-white/60">{item.type === "image" ? "Photo" : "Video"}</span>}
          </footer>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

"use client";

import React from "react";
import { FiPlus } from "react-icons/fi";
import { cn } from "@/lib/utils/cn";

export const BRAND_WHATSAPP_NUMBER = "918368234868";
export const BRAND_WHATSAPP_URL = `https://wa.me/${BRAND_WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi, I want to feature my brand on sharda.social",
)}`;

export interface BrandSlot {
  id: string;
  title: string;
  subtitle: string;
  href?: string;
}

export const DEFAULT_BRAND_SLOT: BrandSlot = {
  id: "default-brand-slot",
  title: "Your brand here",
  subtitle: "$9/month or $99/year",
};

const createDefaultSlots = (side: "left" | "right"): BrandSlot[] =>
  [1, 2, 3, 4].map((index) => ({
    ...DEFAULT_BRAND_SLOT,
    id: `${side}-${index}`,
  }));

const DEFAULT_BRAND_SLOTS: Record<"left" | "right", BrandSlot[]> = {
  left: createDefaultSlots("left"),
  right: createDefaultSlots("right"),
};

interface BrandPlacementCardProps {
  slot?: BrandSlot;
  className?: string;
}

export function BrandPlacementCard({
  slot = DEFAULT_BRAND_SLOT,
  className,
}: BrandPlacementCardProps) {
  const href = slot.href ?? BRAND_WHATSAPP_URL;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${slot.title} — ${slot.subtitle} Contact via WhatsApp`}
      className={cn(
        "relative z-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-muted-foreground/40 bg-card/70 px-5 py-6 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:px-3.5 xl:py-4",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-dashed border-muted-foreground/40 bg-background/70 text-foreground xl:h-9 xl:w-9"
      >
        <FiPlus size={18} className="xl:h-4 xl:w-4" />
      </span>

      <p className="mt-3.5 text-[15px] font-bold tracking-tight text-foreground xl:mt-2.5 xl:text-sm">
        {slot.title}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground xl:text-[11px]">
        {slot.subtitle}
      </p>
    </a>
  );
}

interface BrandPlacementRailProps {
  side: "left" | "right";
  slots?: BrandSlot[];
  className?: string;
}

export default function BrandPlacementRail({
  side,
  slots,
  className,
}: BrandPlacementRailProps) {
  const items = slots ?? DEFAULT_BRAND_SLOTS[side];

  return (
    <aside
      aria-label={
        side === "left"
          ? "Featured brand placements"
          : "Partner brand placements"
      }
      className={cn(
        "sticky top-36 hidden w-44 shrink-0 space-y-3 xl:block 2xl:w-48",
        className,
      )}
    >
      {items.map((slot) => (
        <BrandPlacementCard key={slot.id} slot={slot} />
      ))}
    </aside>
  );
}

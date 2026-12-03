"use client";

import { useRef, type ReactNode } from "react";
import { useGsapReveal } from "@/lib/gsap-animations";

export function HomeMotionWrapper({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  useGsapReveal(containerRef, []);

  return (
    <div ref={containerRef} className="flex min-h-screen flex-col">
      {children}
    </div>
  );
}

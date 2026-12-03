"use client";

import { useEffect, type DependencyList, type RefObject } from "react";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let pluginsRegistered = false;

export function ensureGsapPlugins(): void {
  if (typeof window === "undefined" || pluginsRegistered) return;
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);
  pluginsRegistered = true;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function smoothScrollTo(target: string | Element | number): void {
  if (typeof window === "undefined") return;
  if (prefersReducedMotion()) {
    if (typeof target === "number") {
      window.scrollTo(0, target);
    } else if (typeof target === "string") {
      document.querySelector(target)?.scrollIntoView();
    } else {
      target.scrollIntoView();
    }
    return;
  }
  ensureGsapPlugins();
  gsap.to(window, {
    duration: 0.75,
    scrollTo: typeof target === "number" ? { y: target } : { y: target, offsetY: 20 },
    ease: "power3.out",
  });
}

export function useGsapReveal(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = []
): void {
  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;

    ensureGsapPlugins();
    const ctx = gsap.context(() => {
      const revealEls = gsap.utils.toArray<HTMLElement>('[data-gsap="reveal"]');
      revealEls.forEach((item) => {
        gsap.fromTo(
          item,
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.55,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      });

      const staggerContainers = gsap.utils.toArray<HTMLElement>('[data-gsap="stagger"]');
      staggerContainers.forEach((group) => {
        const children = Array.from(group.children);
        if (children.length === 0) return;
        gsap.fromTo(
          children,
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.5,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: group,
              start: "top 90%",
              once: true,
            },
          }
        );
      });

      const floatEls = gsap.utils.toArray<HTMLElement>('[data-gsap="float"]');
      floatEls.forEach((item, index) => {
        gsap.to(item, {
          y: index % 2 === 0 ? -5 : 5,
          duration: 2.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    }, el);

    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function animateWizardStep(
  el: HTMLElement | null,
  direction: 1 | -1 = 1
): void {
  if (!el || prefersReducedMotion()) return;
  ensureGsapPlugins();
  gsap.fromTo(
    el,
    { x: direction * 24, opacity: 0 },
    { x: 0, opacity: 1, duration: 0.36, ease: "power3.out", clearProps: "transform" }
  );
}

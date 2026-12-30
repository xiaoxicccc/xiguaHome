import { useRef, type RefObject } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

// 开场用同一张题字分四笔落下，结束切回原图，避免切片在缩放时产生细缝。
function enter(island: boolean) {
  if (island) {
    return gsap
      .timeline({ defaults: { ease: "power3.out" } })
      .fromTo(
        ".profile-scene",
        { clipPath: "ellipse(9% 14% at 72% 55%)" },
        { clipPath: "ellipse(114% 122% at 72% 55%)", duration: 1.08, clearProps: "clipPath" },
        0,
      )
      .from(".profile-header", { yPercent: -150, duration: 0.76, ease: "back.out(1.3)" }, 0.14)
      .from(
        ".profile-kicker i",
        { yPercent: 120, rotation: -10, stagger: 0.022, duration: 0.42 },
        0.24,
      )
      .from(
        ".sticker-field svg",
        {
          scale: 0,
          rotation: 35,
          transformOrigin: "50% 50%",
          duration: 0.8,
          ease: "back.out(1.85)",
          stagger: 0.085,
          clearProps: "transform",
        },
        0.18,
      )
      .from(
        ".island-wordmark span",
        {
          stagger: 0.08,
          scale: 0.54,
          yPercent: -42,
          rotate: -12,
          opacity: 0,
          duration: 0.88,
          ease: "back.out(1.65)",
          clearProps: "transform,opacity",
        },
        0.23,
      )
      .from(
        ".profile-quote",
        { scale: 0.9, y: 16, opacity: 0, duration: 0.48, ease: "back.out(1.4)" },
        0.6,
      )
      .from(
        ".profile-entry",
        {
          yPercent: 60,
          rotation: (i) => (i ? 4 : -4),
          opacity: 0,
          stagger: 0.12,
          duration: 0.78,
          clearProps: "transform,opacity",
        },
        0.48,
      )
      .from(".profile-footer", { opacity: 0, duration: 0.44 }, 0.8);
  }
  return gsap
    .timeline({ defaults: { ease: "power3.out" } })
    .from(
      ".profile-scene",
      {
        clipPath: "polygon(0 0,100% 0,100% 0,80% 36%,0 0)",
        duration: 1.05,
        clearProps: "clipPath",
      },
      0,
    )
    .from(".profile-header > *", { y: -28, opacity: 0, duration: 0.62, stagger: 0.065 }, 0.13)
    .from(
      ".profile-kicker i",
      { yPercent: 120, rotation: 14, stagger: 0.025, duration: 0.45 },
      0.17,
    )
    .set(".profile-intro h1 img", { visibility: "hidden" }, 0)
    .set(".profile-glyphs", { visibility: "visible" }, 0)
    .from(
      ".profile-glyphs i",
      {
        yPercent: 66,
        rotation: (i) => (i % 2 ? 10 : -12),
        opacity: 0,
        duration: 0.67,
        stagger: 0.085,
        ease: "back.out(1.5)",
      },
      0.19,
    )
    .set(".profile-intro h1 img", { clearProps: "visibility" }, 1.14)
    .set(".profile-glyphs", { clearProps: "visibility" }, 1.14)
    .from(".profile-quote", { y: 22, opacity: 0, duration: 0.54 }, 0.54)
    .from(
      ".profile-entry",
      {
        yPercent: 48,
        opacity: 0,
        rotation: (i) => (i ? 4 : -4),
        stagger: 0.09,
        duration: 0.74,
        clearProps: "transform,opacity",
      },
      0.38,
    )
    .from(".profile-footer", { opacity: 0, y: 12, duration: 0.42 }, 0.65);
}

export function useProfileMotion(
  ref: RefObject<HTMLDivElement | null>,
  motion: boolean,
  island: boolean,
) {
  const played = useRef(false);

  useGSAP(
    () => {
      if (!motion || !ref.current) return;
      if (!played.current)
        enter(island).call(() => {
          played.current = true;
        });

      const root = ref.current;
      const reel = root.querySelector<HTMLElement>(".profile-reel")!;
      const camera = root.querySelector<HTMLElement>(".profile-camera")!;
      const quick = root.querySelector<HTMLElement>(".profile-quick")!;
      const deck = root.querySelector<HTMLElement>(".quick-deck")!;
      const clamp = gsap.utils.clamp(0, 1);

      const scene = gsap
        .timeline({ paused: true, defaults: { ease: "none" } })
        .to(
          ".profile-cover",
          { scale: 0.54, rotation: -5, borderRadius: 44, duration: 0.86, ease: "power1.inOut" },
          0,
        )
        .fromTo(".profile-type div:first-child", { xPercent: -15 }, { xPercent: 5, duration: 1 }, 0)
        .fromTo(".profile-type div:last-child", { xPercent: 15 }, { xPercent: -5, duration: 1 }, 0)
        .fromTo(".profile-orbit", { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.31)
        .fromTo(
          ".profile-orbit path",
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.26, stagger: 0.21 },
          0.32,
        );

      const mm = gsap.matchMedia();
      mm.add({ wide: "(min-width: 900px)", compact: "(max-width: 899px)" }, (context) => {
        const wide = context.conditions?.wide;
        const hand = gsap
          .timeline({ paused: true })
          .from(".quick-heading", { y: 44, opacity: 0, duration: 0.38 }, 0)
          .from(
            ".quick-slot",
            wide
              ? {
                  xPercent: (i) => (3 - i) * 90,
                  yPercent: (i) => -13 - (i - 3) ** 2 * 1.75,
                  rotation: (i) => (i - 3) * -8,
                  ease: "power1.inOut",
                  stagger: { amount: 0.11, from: "center" },
                  duration: 0.57,
                }
              : { y: 44, rotation: (i) => (i % 2 ? 5 : -5), duration: 0.56, stagger: 0.045 },
            wide ? 0.32 : 0.14,
          );

        // 用一个滚动监听器驱动两条可倒放的时间线。只在尺寸变化时测量布局。
        const scrubScene = gsap.quickTo(scene, "progress", { duration: 0.3, ease: "power2.out" });
        const scrubHand = gsap.quickTo(hand, "progress", { duration: 0.26, ease: "power2.out" });
        let start = 0,
          travel = 1,
          reveal = 0,
          spread = 1;
        const scroll = () => {
          const y = window.scrollY;
          scrubScene(clamp((y - start) / travel));
          scrubHand(clamp((y - reveal) / spread));
        };
        const measure = () => {
          const height = window.innerHeight;
          // 矮屏先完整滚过首屏，再固定画框，保留所有控件的可见性。
          start = Math.max(0, camera.offsetHeight - height);
          camera.style.top = -start + "px";
          travel = Math.max(1, reel.offsetHeight - camera.offsetHeight);
          reveal = quick.offsetTop - height * 0.95;
          spread = wide
            ? height * 0.88
            : Math.min(height * 0.95, deck.offsetTop + deck.offsetHeight);
          scroll();
        };
        const observer = new ResizeObserver(measure);
        observer.observe(camera);
        observer.observe(quick);
        measure();
        window.addEventListener("resize", measure);
        window.addEventListener("scroll", scroll, { passive: true });
        return () => {
          observer.disconnect();
          window.removeEventListener("resize", measure);
          window.removeEventListener("scroll", scroll);
          camera.style.removeProperty("top");
        };
      });
      return () => mm.revert();
    },
    { scope: ref, dependencies: [motion, island], revertOnUpdate: true },
  );
}

"use client";

import dynamic from "next/dynamic";

const ClientLottie = dynamic(
  () =>
    import("lottie-react").then((mod) => {
      const LottieComponent = mod.LottieSvg;
      function WrappedLottie({
        animationData,
        className,
      }: {
        animationData: Record<string, unknown>;
        className?: string;
      }) {
        return (
          <LottieComponent
            src={animationData}
            autoplay
            loop
            className={className}
          />
        );
      }
      return WrappedLottie;
    }),
  { ssr: false }
);

export function LottiePlayer({
  animationData,
  className,
}: {
  animationData: Record<string, unknown>;
  className?: string;
}) {
  return <ClientLottie animationData={animationData} className={className} />;
}

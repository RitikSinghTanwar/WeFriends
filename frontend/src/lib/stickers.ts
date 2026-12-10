import { createAvatar } from "@dicebear/core";
import * as openPeeps from "@dicebear/open-peeps";

export interface LottieLayerColor {
  r: number;
  g: number;
  b: number;
}

export interface MotionStickerDef {
  id: string;
  label: string;
  animationData: Record<string, unknown>;
}

export interface OpenPeepsStickerDef {
  id: string;
  label: string;
  seed: string;
  bg: string;
  face: string[];
  clothingColor: string[];
}

function makeAnimatedBlobLottie({
  name,
  primary,
  accent,
  cheek,
  mode,
}: {
  name: string;
  primary: [number, number, number];
  accent: [number, number, number];
  cheek: [number, number, number];
  mode: "bounce" | "wave" | "pulse" | "spin" | "float";
}): Record<string, unknown> {
  const c = (rgb: [number, number, number]) => [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1];

  const bodyPosKeyframes =
    mode === "bounce"
      ? [
          { t: 0, s: [60, 66, 0], e: [60, 52, 0] },
          { t: 15, s: [60, 52, 0], e: [60, 68, 0] },
          { t: 30, s: [60, 68, 0], e: [60, 54, 0] },
          { t: 45, s: [60, 54, 0], e: [60, 66, 0] },
          { t: 60, s: [60, 66, 0] },
        ]
      : mode === "float"
        ? [
            { t: 0, s: [60, 63, 0], e: [60, 55, 0] },
            { t: 30, s: [60, 55, 0], e: [60, 63, 0] },
            { t: 60, s: [60, 63, 0] },
          ]
        : { a: 0, k: [60, 62, 0] };

  const bodyScaleKeyframes =
    mode === "pulse"
      ? [
          { t: 0, s: [100, 100, 100], e: [112, 92, 100] },
          { t: 15, s: [112, 92, 100], e: [96, 110, 100] },
          { t: 30, s: [96, 110, 100], e: [108, 95, 100] },
          { t: 45, s: [108, 95, 100], e: [100, 100, 100] },
          { t: 60, s: [100, 100, 100] },
        ]
      : mode === "bounce"
        ? [
            { t: 0, s: [108, 92, 100], e: [94, 108, 100] },
            { t: 15, s: [94, 108, 100], e: [110, 90, 100] },
            { t: 30, s: [110, 90, 100], e: [96, 106, 100] },
            { t: 45, s: [96, 106, 100], e: [108, 92, 100] },
            { t: 60, s: [108, 92, 100] },
          ]
        : { a: 0, k: [100, 100, 100] };

  const bodyRotKeyframes =
    mode === "wave"
      ? [
          { t: 0, s: [-6], e: [8] },
          { t: 15, s: [8], e: [-8] },
          { t: 30, s: [-8], e: [8] },
          { t: 45, s: [8], e: [-6] },
          { t: 60, s: [-6] },
        ]
      : { a: 0, k: 0 };

  const sparkRotKeyframes =
    mode === "spin" || mode === "wave"
      ? [
          { t: 0, s: [0], e: [360] },
          { t: 60, s: [360] },
        ]
      : [
          { t: 0, s: [-15], e: [15] },
          { t: 30, s: [15], e: [-15] },
          { t: 60, s: [-15] },
        ];

  const sparkScaleKeyframes = [
    { t: 0, s: [75, 75, 100], e: [118, 118, 100] },
    { t: 30, s: [118, 118, 100], e: [75, 75, 100] },
    { t: 60, s: [75, 75, 100] },
  ];

  return {
    v: "5.7.4",
    fr: 30,
    ip: 0,
    op: 60,
    w: 120,
    h: 120,
    nm: name,
    ddd: 0,
    assets: [],
    layers: [
      {
        ddd: 0,
        ind: 1,
        ty: 4,
        nm: "SparkLeft",
        sr: 1,
        ks: {
          o: { a: 0, k: 95 },
          r: { a: 1, k: sparkRotKeyframes },
          p: { a: 0, k: [20, 26, 0] },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 1, k: sparkScaleKeyframes },
        },
        shapes: [
          {
            ty: "sr",
            sy: 1,
            pt: { a: 0, k: 4 },
            p: { a: 0, k: [0, 0] },
            r: { a: 0, k: 0 },
            ir: { a: 0, k: 3 },
            is: { a: 0, k: 0 },
            or: { a: 0, k: 9 },
            os: { a: 0, k: 0 },
          },
          { ty: "fl", c: { a: 0, k: c(accent) }, o: { a: 0, k: 100 } },
        ],
        ip: 0,
        op: 60,
        st: 0,
      },
      {
        ddd: 0,
        ind: 2,
        ty: 4,
        nm: "SparkRight",
        sr: 1,
        ks: {
          o: { a: 0, k: 95 },
          r: { a: 1, k: sparkRotKeyframes },
          p: { a: 0, k: [100, 28, 0] },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 1, k: sparkScaleKeyframes },
        },
        shapes: [
          {
            ty: "sr",
            sy: 1,
            pt: { a: 0, k: 5 },
            p: { a: 0, k: [0, 0] },
            r: { a: 0, k: 0 },
            ir: { a: 0, k: 4 },
            is: { a: 0, k: 0 },
            or: { a: 0, k: 10 },
            os: { a: 0, k: 0 },
          },
          { ty: "fl", c: { a: 0, k: c(accent) }, o: { a: 0, k: 100 } },
        ],
        ip: 0,
        op: 60,
        st: 0,
      },
      {
        ddd: 0,
        ind: 3,
        ty: 4,
        nm: "Character",
        sr: 1,
        ks: {
          o: { a: 0, k: 100 },
          r: Array.isArray(bodyRotKeyframes) ? { a: 1, k: bodyRotKeyframes } : bodyRotKeyframes,
          p: Array.isArray(bodyPosKeyframes) ? { a: 1, k: bodyPosKeyframes } : bodyPosKeyframes,
          a: { a: 0, k: [0, 0, 0] },
          s: Array.isArray(bodyScaleKeyframes) ? { a: 1, k: bodyScaleKeyframes } : bodyScaleKeyframes,
        },
        shapes: [
          {
            ty: "gr",
            nm: "Head",
            it: [
              { ty: "rc", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [68, 62] }, r: { a: 0, k: 26 } },
              { ty: "st", c: { a: 0, k: [1, 1, 1, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 6 } },
              { ty: "fl", c: { a: 0, k: c(primary) }, o: { a: 0, k: 100 } },
            ],
          },
          {
            ty: "gr",
            nm: "Ears",
            it: [
              { ty: "el", p: { a: 0, k: [-24, -28] }, s: { a: 0, k: [18, 18] } },
              { ty: "el", p: { a: 0, k: [24, -28] }, s: { a: 0, k: [18, 18] } },
              { ty: "fl", c: { a: 0, k: c(accent) }, o: { a: 0, k: 100 } },
            ],
          },
          {
            ty: "gr",
            nm: "Cheeks",
            it: [
              { ty: "el", p: { a: 0, k: [-19, 6] }, s: { a: 0, k: [11, 7] } },
              { ty: "el", p: { a: 0, k: [19, 6] }, s: { a: 0, k: [11, 7] } },
              { ty: "fl", c: { a: 0, k: c(cheek) }, o: { a: 0, k: 75 } },
            ],
          },
          {
            ty: "gr",
            nm: "Eyes",
            it: [
              { ty: "el", p: { a: 0, k: [-12, -5] }, s: { a: 0, k: [8, 10] } },
              { ty: "el", p: { a: 0, k: [12, -5] }, s: { a: 0, k: [8, 10] } },
              { ty: "fl", c: { a: 0, k: [0.1, 0.1, 0.16, 1] }, o: { a: 0, k: 100 } },
            ],
          },
          {
            ty: "gr",
            nm: "Smile",
            it: [
              { ty: "rc", p: { a: 0, k: [0, 9] }, s: { a: 0, k: [18, 8] }, r: { a: 0, k: 6 } },
              { ty: "fl", c: { a: 0, k: [0.1, 0.1, 0.16, 1] }, o: { a: 0, k: 100 } },
            ],
          },
        ],
        ip: 0,
        op: 60,
        st: 0,
      },
    ],
  };
}

export const MOTION_STICKERS: MotionStickerDef[] = [
  {
    id: "wave-buddy",
    label: "Hey!",
    animationData: makeAnimatedBlobLottie({
      name: "wave-buddy",
      primary: [124, 92, 255],
      accent: [255, 200, 87],
      cheek: [255, 128, 171],
      mode: "wave",
    }),
  },
  {
    id: "happy-bounce",
    label: "Yay!",
    animationData: makeAnimatedBlobLottie({
      name: "happy-bounce",
      primary: [255, 196, 77],
      accent: [255, 111, 145],
      cheek: [255, 111, 145],
      mode: "bounce",
    }),
  },
  {
    id: "love-pulse",
    label: "Love",
    animationData: makeAnimatedBlobLottie({
      name: "love-pulse",
      primary: [244, 63, 94],
      accent: [253, 186, 116],
      cheek: [255, 228, 230],
      mode: "pulse",
    }),
  },
  {
    id: "party-spin",
    label: "Party",
    animationData: makeAnimatedBlobLottie({
      name: "party-spin",
      primary: [16, 185, 129],
      accent: [250, 204, 21],
      cheek: [251, 113, 133],
      mode: "spin",
    }),
  },
  {
    id: "chill-cloud",
    label: "Chill",
    animationData: makeAnimatedBlobLottie({
      name: "chill-cloud",
      primary: [56, 189, 248],
      accent: [167, 139, 250],
      cheek: [244, 114, 182],
      mode: "float",
    }),
  },
  {
    id: "hype-orange",
    label: "Hype",
    animationData: makeAnimatedBlobLottie({
      name: "hype-orange",
      primary: [249, 115, 22],
      accent: [250, 204, 21],
      cheek: [254, 202, 202],
      mode: "bounce",
    }),
  },
  {
    id: "mint-wink",
    label: "Nice!",
    animationData: makeAnimatedBlobLottie({
      name: "mint-wink",
      primary: [20, 184, 166],
      accent: [103, 232, 249],
      cheek: [253, 164, 175],
      mode: "wave",
    }),
  },
  {
    id: "grape-vibe",
    label: "Vibe",
    animationData: makeAnimatedBlobLottie({
      name: "grape-vibe",
      primary: [168, 85, 247],
      accent: [244, 114, 182],
      cheek: [251, 207, 232],
      mode: "pulse",
    }),
  },
];

export const OPEN_PEEPS_STICKERS: OpenPeepsStickerDef[] = [
  { id: "peep-hi", label: "Hey there!", seed: "DoodlePeepHi", bg: "e0e7ff", face: ["smileBig"], clothingColor: ["6366f1"] },
  { id: "peep-love", label: "Love it", seed: "DoodlePeepLove", bg: "ffe4e6", face: ["lovingGrin1"], clothingColor: ["f43f5e"] },
  { id: "peep-omg", label: "OMG!", seed: "DoodlePeepOmg", bg: "fef3c7", face: ["awe"], clothingColor: ["f59e0b"] },
  { id: "peep-chill", label: "Chill vibes", seed: "DoodlePeepChill", bg: "cffafe", face: ["calm"], clothingColor: ["0891b2"] },
  { id: "peep-haha", label: "Haha!", seed: "DoodlePeepHaha", bg: "dcfce7", face: ["smileLOL"], clothingColor: ["10b981"] },
  { id: "peep-think", label: "Hmm...", seed: "DoodlePeepThink", bg: "f3e8ff", face: ["contempt"], clothingColor: ["9333ea"] },
  { id: "peep-coffee", label: "Coffee?", seed: "DoodlePeepCoffee", bg: "ffedd5", face: ["smile"], clothingColor: ["ea580c"] },
  { id: "peep-cute", label: "Cute!", seed: "DoodlePeepCute", bg: "fce7f3", face: ["cute"], clothingColor: ["db2777"] },
  { id: "peep-wink", label: "You got it", seed: "DoodlePeepWink", bg: "dbeafe", face: ["cheeky"], clothingColor: ["2563eb"] },
  { id: "peep-driven", label: "Let's go!", seed: "DoodlePeepGo", bg: "ecfccb", face: ["driven"], clothingColor: ["65a30d"] },
  { id: "peep-tired", label: "Sleepy", seed: "DoodlePeepTired", bg: "e2e8f0", face: ["tired"], clothingColor: ["475569"] },
  { id: "peep-cheers", label: "Cheers!", seed: "DoodlePeepCheers", bg: "fef9c3", face: ["smileTeeth"], clothingColor: ["ca8a04"] },
];

const openPeepsCache = new Map<string, string>();

export function getMotionStickerById(id: string): MotionStickerDef | null {
  return MOTION_STICKERS.find((s) => s.id === id) ?? null;
}

export function getOpenPeepsStickerById(id: string): OpenPeepsStickerDef | null {
  return OPEN_PEEPS_STICKERS.find((s) => s.id === id) ?? null;
}

export function getOpenPeepsStickerUri(id: string): string {
  const cached = openPeepsCache.get(id);
  if (cached) return cached;

  const def = getOpenPeepsStickerById(id) ?? OPEN_PEEPS_STICKERS[0];
  const uri = createAvatar(openPeeps, {
    seed: def.seed,
    backgroundColor: [def.bg],
    face: def.face as never,
    clothingColor: def.clothingColor,
    size: 160,
  }).toDataUri();
  openPeepsCache.set(id, uri);
  return uri;
}

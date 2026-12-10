import { createAvatar } from "@dicebear/core";
import * as openPeeps from "@dicebear/open-peeps";
import * as toonHead from "@dicebear/toon-head";

export type MotionEffect =
  | "bounce"
  | "wave"
  | "pulse"
  | "spin"
  | "float"
  | "shake";

export interface MotionStickerDef {
  id: string;
  label: string;
  seed: string;
  bg: string;
  badgeColor: string;
  effect: MotionEffect;
  accentType: "hearts" | "stars" | "confetti" | "sparks" | "zzz" | "music";
  mouth?: string;
}

export interface OpenPeepsStickerDef {
  id: string;
  label: string;
  seed: string;
  bg: string;
  face: string[];
  clothingColor: string[];
  head?: string[];
  accessories?: string[];
  tagColor?: string;
}

export const MOTION_STICKERS: MotionStickerDef[] = [
  { id: "wave-buddy", label: "Hey!", seed: "MotionHey1", bg: "ede9fe", badgeColor: "#7c3aed", effect: "wave", accentType: "sparks" },
  { id: "happy-bounce", label: "Yay!", seed: "MotionYay2", bg: "fef3c7", badgeColor: "#d97706", effect: "bounce", accentType: "confetti" },
  { id: "love-pulse", label: "Love", seed: "MotionLove3", bg: "ffe4e6", badgeColor: "#e11d48", effect: "pulse", accentType: "hearts" },
  { id: "party-spin", label: "Party", seed: "MotionParty4", bg: "dcfce7", badgeColor: "#059669", effect: "bounce", accentType: "confetti" },
  { id: "chill-cloud", label: "Chill", seed: "MotionChill5", bg: "e0f2fe", badgeColor: "#0284c7", effect: "float", accentType: "music" },
  { id: "hype-orange", label: "Hype", seed: "MotionHype6", bg: "ffedd5", badgeColor: "#ea580c", effect: "bounce", accentType: "sparks" },
  { id: "mint-wink", label: "Nice!", seed: "MotionNice7", bg: "ccfbf1", badgeColor: "#0d9488", effect: "wave", accentType: "stars" },
  { id: "grape-vibe", label: "Vibe", seed: "MotionVibe8", bg: "f3e8ff", badgeColor: "#9333ea", effect: "pulse", accentType: "music" },
  { id: "haha-lol", label: "Haha!", seed: "MotionLol9", bg: "ecfccb", badgeColor: "#65a30d", effect: "shake", accentType: "sparks" },
  { id: "omg-wow", label: "OMG!", seed: "MotionOmg10", bg: "fef9c3", badgeColor: "#ca8a04", effect: "pulse", accentType: "stars" },
  { id: "warm-hug", label: "Hugs!", seed: "MotionHugs11", bg: "fce7f3", badgeColor: "#db2777", effect: "pulse", accentType: "hearts" },
  { id: "good-night", label: "Night", seed: "MotionZzz12", bg: "e0e7ff", badgeColor: "#4f46e5", effect: "float", accentType: "zzz" },
  { id: "good-morning", label: "GM!", seed: "MotionGm13", bg: "fef3c7", badgeColor: "#ea580c", effect: "wave", accentType: "stars" },
  { id: "fire-lit", label: "Lit!", seed: "MotionLit14", bg: "fee2e2", badgeColor: "#dc2626", effect: "shake", accentType: "sparks" },
  { id: "music-groove", label: "Dance", seed: "MotionDance15", bg: "fae8ff", badgeColor: "#c026d3", effect: "wave", accentType: "music" },
  { id: "star-super", label: "Star!", seed: "MotionStar16", bg: "dbeafe", badgeColor: "#2563eb", effect: "spin", accentType: "stars" },
  { id: "miss-you", label: "Miss U", seed: "MotionMiss17", bg: "ffe4e6", badgeColor: "#be123c", effect: "float", accentType: "hearts" },
  { id: "thumbs-ok", label: "Done!", seed: "MotionOk18", bg: "d1fae5", badgeColor: "#047857", effect: "bounce", accentType: "sparks" },
  { id: "cool-shades", label: "Cool", seed: "MotionCool19", bg: "cffafe", badgeColor: "#0e7490", effect: "float", accentType: "stars" },
  { id: "thank-you", label: "Thanks", seed: "MotionThx20", bg: "fdf2f8", badgeColor: "#be185d", effect: "pulse", accentType: "hearts" },
  { id: "cheers-go", label: "Cheers!", seed: "MotionCheers21", bg: "fef08a", badgeColor: "#a16207", effect: "bounce", accentType: "confetti" },
  { id: "lets-go", label: "Let's Go", seed: "MotionGo22", bg: "e0e7ff", badgeColor: "#4338ca", effect: "shake", accentType: "sparks" },
  { id: "sleepy-mood", label: "Sleepy", seed: "MotionSleep23", bg: "e2e8f0", badgeColor: "#475569", effect: "float", accentType: "zzz" },
  { id: "peace-out", label: "Peace", seed: "MotionPeace24", bg: "dcfce7", badgeColor: "#15803d", effect: "wave", accentType: "confetti" },
];

export const OPEN_PEEPS_STICKERS: OpenPeepsStickerDef[] = [
  { id: "peep-hi", label: "Hey there!", seed: "DoodlePeepHi", bg: "e0e7ff", face: ["smileBig"], clothingColor: ["6366f1"], head: ["short1"] },
  { id: "peep-love", label: "Love it", seed: "DoodlePeepLove", bg: "ffe4e6", face: ["lovingGrin1"], clothingColor: ["f43f5e"], head: ["longBangs"] },
  { id: "peep-omg", label: "OMG!", seed: "DoodlePeepOmg", bg: "fef3c7", face: ["awe"], clothingColor: ["f59e0b"], head: ["afro"] },
  { id: "peep-chill", label: "Chill vibes", seed: "DoodlePeepChill", bg: "cffafe", face: ["calm"], clothingColor: ["0891b2"], head: ["hatBeanie"], accessories: ["sunglasses"] },
  { id: "peep-haha", label: "Haha!", seed: "DoodlePeepHaha", bg: "dcfce7", face: ["smileLOL"], clothingColor: ["10b981"], head: ["bun"] },
  { id: "peep-think", label: "Hmm...", seed: "DoodlePeepThink", bg: "f3e8ff", face: ["suspicious"], clothingColor: ["9333ea"], head: ["medium2"], accessories: ["glasses2"] },
  { id: "peep-coffee", label: "Coffee?", seed: "DoodlePeepCoffee", bg: "ffedd5", face: ["smile"], clothingColor: ["ea580c"], head: ["pomp"] },
  { id: "peep-cute", label: "Cute!", seed: "DoodlePeepCute", bg: "fce7f3", face: ["cute"], clothingColor: ["db2777"], head: ["buns"] },
  { id: "peep-wink", label: "You got it", seed: "DoodlePeepWink", bg: "dbeafe", face: ["cheeky"], clothingColor: ["2563eb"], head: ["short3"] },
  { id: "peep-driven", label: "Let's go!", seed: "DoodlePeepGo", bg: "ecfccb", face: ["driven"], clothingColor: ["65a30d"], head: ["hatHip"] },
  { id: "peep-tired", label: "Sleepy", seed: "DoodlePeepTired", bg: "e2e8f0", face: ["tired"], clothingColor: ["475569"], head: ["mediumBangs"] },
  { id: "peep-cheers", label: "Cheers!", seed: "DoodlePeepCheers", bg: "fef9c3", face: ["smileTeethGap"], clothingColor: ["ca8a04"], head: ["longCurly"] },
  { id: "peep-happy", label: "Yum!", seed: "DoodlePeepYum", bg: "ffedd5", face: ["eatingHappy"], clothingColor: ["ea580c"], head: ["dreads1"] },
  { id: "peep-proud", label: "Proud!", seed: "DoodlePeepProud", bg: "fae8ff", face: ["lovingGrin2"], clothingColor: ["a21caf"], head: ["medium1"] },
  { id: "peep-explain", label: "Listen...", seed: "DoodlePeepExplain", bg: "e0f2fe", face: ["explaining"], clothingColor: ["0284c7"], head: ["bangs"], accessories: ["glasses"] },
  { id: "peep-shook", label: "No way!", seed: "DoodlePeepNoWay", bg: "fee2e2", face: ["hectic"], clothingColor: ["dc2626"], head: ["mohawk"] },
  { id: "peep-serious", label: "Really?", seed: "DoodlePeepReally", bg: "f1f5f9", face: ["serious"], clothingColor: ["334155"], head: ["flatTop"], accessories: ["sunglasses2"] },
  { id: "peep-concerned", label: "Uh oh", seed: "DoodlePeepUhOh", bg: "fef3c7", face: ["concerned"], clothingColor: ["b45309"], head: ["short2"] },
  { id: "peep-blank", label: "Bruh", seed: "DoodlePeepBruh", bg: "e4e4e7", face: ["blank"], clothingColor: ["52525b"], head: ["noHair1"] },
  { id: "peep-calm", label: "All good", seed: "DoodlePeepGood", bg: "d1fae5", face: ["eyesClosed"], clothingColor: ["059669"], head: ["long"] },
  { id: "peep-angry", label: "Grrr!", seed: "DoodlePeepAngry", bg: "fecdd3", face: ["angryWithFang"], clothingColor: ["be123c"], head: ["spiky" === "spiky" ? "mohawk2" : "short4"] },
  { id: "peep-shy", label: "Aww", seed: "DoodlePeepAww", bg: "fdf2f8", face: ["solemn"], clothingColor: ["be185d"], head: ["bangs2"] },
  { id: "peep-cool", label: "Boss!", seed: "DoodlePeepBoss", bg: "dbeafe", face: ["contempt"], clothingColor: ["1d4ed8"], head: ["cornrows"], accessories: ["glasses3"] },
  { id: "peep-party", label: "Weekend!", seed: "DoodlePeepWknd", bg: "ede9fe", face: ["smileBig"], clothingColor: ["7c3aed"], head: ["twists"] },
];

export const BONUS_REACTION_STICKERS: OpenPeepsStickerDef[] = [
  { id: "peep-brb", label: "BRB", seed: "BonusBrb", bg: "e0f2fe", face: ["smile"], clothingColor: ["0369a1"], head: ["short4"] },
  { id: "peep-omw", label: "On my way!", seed: "BonusOmw", bg: "dcfce7", face: ["driven"], clothingColor: ["15803d"], head: ["hatHip"] },
  { id: "peep-miss", label: "Miss you!", seed: "BonusMiss", bg: "ffe4e6", face: ["lovingGrin1"], clothingColor: ["e11d48"], head: ["longBangs"] },
  { id: "peep-gg", label: "GG!", seed: "BonusGg", bg: "f3e8ff", face: ["cheeky"], clothingColor: ["7e22ce"], head: ["short5"], accessories: ["sunglasses"] },
  { id: "peep-wait", label: "Wait what?", seed: "BonusWait", bg: "fef3c7", face: ["awe"], clothingColor: ["d97706"], head: ["medium3"] },
  { id: "peep-tea", label: "Spill tea", seed: "BonusTea", bg: "fce7f3", face: ["suspicious"], clothingColor: ["db2777"], head: ["bun2"], accessories: ["glasses4"] },
  { id: "peep-busy", label: "At work", seed: "BonusWork", bg: "e2e8f0", face: ["explaining"], clothingColor: ["334155"], head: ["mediumStraight"], accessories: ["glasses5"] },
  { id: "peep-same", label: "Same here", seed: "BonusSame", bg: "cffafe", face: ["calm"], clothingColor: ["0e7490"], head: ["short1"] },
  { id: "peep-legend", label: "Legend!", seed: "BonusLegend", bg: "fef08a", face: ["lovingGrin2"], clothingColor: ["a16207"], head: ["afro"] },
  { id: "peep-oops", label: "Oops!", seed: "BonusOops", bg: "ffedd5", face: ["concernedFear"], clothingColor: ["c2410c"], head: ["bantuKnots"] },
  { id: "peep-hype", label: "Let's party!", seed: "BonusHype", bg: "fae8ff", face: ["smileLOL"], clothingColor: ["a21caf"], head: ["twists2"] },
  { id: "peep-bye", label: "See ya!", seed: "BonusBye", bg: "dbeafe", face: ["smileBig"], clothingColor: ["2563eb"], head: ["hatBeanie"] },
];

const openPeepsCache = new Map<string, string>();
const motionCharacterCache = new Map<string, string>();

const ALL_STATIC_PEEPS = [...OPEN_PEEPS_STICKERS, ...BONUS_REACTION_STICKERS];

export function getMotionStickerById(id: string): MotionStickerDef | null {
  return MOTION_STICKERS.find((s) => s.id === id) ?? null;
}

export function getMotionStickerUri(id: string): string {
  const cached = motionCharacterCache.get(id);
  if (cached) return cached;

  const def = getMotionStickerById(id) ?? MOTION_STICKERS[0];
  const uri = createAvatar(toonHead, {
    seed: def.seed,
    backgroundColor: [def.bg],
    size: 160,
  }).toDataUri();
  motionCharacterCache.set(id, uri);
  return uri;
}

export function getOpenPeepsStickerById(id: string): OpenPeepsStickerDef | null {
  return ALL_STATIC_PEEPS.find((s) => s.id === id) ?? null;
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
    head: def.head as never,
    accessories: def.accessories as never,
    accessoriesProbability: def.accessories?.length ? 100 : 0,
    size: 160,
  }).toDataUri();
  openPeepsCache.set(id, uri);
  return uri;
}

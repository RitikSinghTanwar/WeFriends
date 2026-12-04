const DICEBEAR_BASE = "https://api.dicebear.com/9.x";

function styleForGender(gender: string | null | undefined): string {
  if (!gender) return "identicon";
  const g = gender.trim().toLowerCase();
  if (g === "female") return "lorelei";
  if (g === "male") return "adventurer";
  return "bottts";
}

export function dicebearUrl(
  seed: string,
  gender: string | null | undefined
): string {
  const style = styleForGender(gender);
  const params = new URLSearchParams({ seed, size: "128" });
  if (style === "adventurer") params.set("gender[]", "male");
  if (style === "lorelei") params.set("gender[]", "female");
  return `${DICEBEAR_BASE}/${style}/png?${params.toString()}`;
}

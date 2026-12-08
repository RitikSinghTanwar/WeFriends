import type { CompatibilityScore } from "@/components/discovery/compatibility-card";

export interface UserProfile {
  interests: string[];
  preferredActivities?: string[];
  availabilityStatus?: string | null;
  conversationStyle?: string | null;
  distanceKm?: number;
  bio?: string | null;
  profession?: string | null;
}

/**
 * Calculate friendship compatibility score based on multiple factors
 */
export function calculateCompatibilityScore(
  currentUser: UserProfile,
  targetUser: UserProfile
): CompatibilityScore {
  let totalScore = 0;
  let maxScore = 0;
  const reasons: string[] = [];
  const matchingInterests: string[] = [];

  // 1. Shared Interests (30% weight)
  const interestsWeight = 30;
  const currentInterests = new Set(
    currentUser.interests.map((i) => i.toLowerCase())
  );
  const targetInterests = new Set(
    targetUser.interests.map((i) => i.toLowerCase())
  );

  const sharedInterests = targetUser.interests.filter((interest) =>
    currentInterests.has(interest.toLowerCase())
  );

  if (sharedInterests.length > 0) {
    matchingInterests.push(...sharedInterests.slice(0, 3));
    const interestMatch =
      (sharedInterests.length / Math.max(currentUser.interests.length, 1)) * 100;
    totalScore += (interestMatch / 100) * interestsWeight;
    
    if (sharedInterests.length === 1) {
      reasons.push(`you both enjoy ${sharedInterests[0].toLowerCase()}`);
    } else if (sharedInterests.length === 2) {
      reasons.push(
        `you both enjoy ${sharedInterests[0].toLowerCase()} and ${sharedInterests[1].toLowerCase()}`
      );
    } else {
      reasons.push(
        `you both enjoy ${sharedInterests.slice(0, 2).map(i => i.toLowerCase()).join(", ")}, and more`
      );
    }
  }
  maxScore += interestsWeight;

  // 2. Preferred Activities (25% weight) - Based on bio/profession
  const activitiesWeight = 25;
  if (currentUser.bio && targetUser.bio) {
    const currentKeywords = extractActivityKeywords(currentUser.bio);
    const targetKeywords = extractActivityKeywords(targetUser.bio);
    const commonActivities = currentKeywords.filter((kw) =>
      targetKeywords.includes(kw)
    );

    if (commonActivities.length > 0) {
      const activityMatch = (commonActivities.length / Math.max(currentKeywords.length, 1)) * 100;
      totalScore += (activityMatch / 100) * activitiesWeight;
      
      if (commonActivities.includes("coffee")) {
        reasons.push("relaxed hangouts");
        matchingInterests.push("coffee");
      } else if (commonActivities.includes("books")) {
        reasons.push("thoughtful books");
        matchingInterests.push("books");
      } else if (commonActivities.includes("fitness")) {
        reasons.push("healthy routines");
        matchingInterests.push("fitness");
      }
    } else {
      // Partial score for having similar bio structure
      totalScore += activitiesWeight * 0.3;
    }
  } else {
    // Partial score if one has activities info
    totalScore += activitiesWeight * 0.4;
  }
  maxScore += activitiesWeight;

  // 3. Availability (20% weight)
  const availabilityWeight = 20;
  if (
    currentUser.availabilityStatus &&
    targetUser.availabilityStatus &&
    currentUser.availabilityStatus === targetUser.availabilityStatus
  ) {
    totalScore += availabilityWeight;
    reasons.push("matching availability");
  } else if (currentUser.availabilityStatus || targetUser.availabilityStatus) {
    // Partial score for having availability set
    totalScore += availabilityWeight * 0.5;
  }
  maxScore += availabilityWeight;

  // 4. Conversation Preferences (15% weight) - Based on bio tone
  const conversationWeight = 15;
  if (currentUser.bio && targetUser.bio) {
    const currentTone = analyzeBioTone(currentUser.bio);
    const targetTone = analyzeBioTone(targetUser.bio);

    if (currentTone === targetTone) {
      totalScore += conversationWeight;
      if (currentTone === "deep") {
        reasons.push("thoughtful conversations");
      } else if (currentTone === "casual") {
        reasons.push("easy-going chats");
      }
    } else {
      totalScore += conversationWeight * 0.5;
    }
  } else {
    totalScore += conversationWeight * 0.6;
  }
  maxScore += conversationWeight;

  // 5. Distance Range (10% weight)
  const distanceWeight = 10;
  const distance = targetUser.distanceKm ?? 0;
  if (distance <= 2) {
    totalScore += distanceWeight;
    reasons.push("very close by");
  } else if (distance <= 5) {
    totalScore += distanceWeight * 0.8;
  } else if (distance <= 10) {
    totalScore += distanceWeight * 0.5;
  } else {
    totalScore += distanceWeight * 0.3;
  }
  maxScore += distanceWeight;

  // Calculate final percentage - round to nearest even number for consistency
  let percentage = Math.round((totalScore / maxScore) * 100);
  
  // Ensure minimum floor of 45% and cap at 98%
  if (percentage < 45) {
    percentage = 45;
  } else if (percentage > 98) {
    percentage = 98;
  }
  
  // Round to even number for visual consistency
  if (percentage % 2 !== 0 && percentage > 45) {
    percentage = Math.round(percentage / 2) * 2;
  }

  // Build reason text
  let reasonText = "You both ";
  if (reasons.length === 0) {
    reasonText = "A potential connection based on your profiles and proximity.";
  } else if (reasons.length === 1) {
    reasonText = `You both ${reasons[0]}, a blend that naturally deepens connection.`;
  } else if (reasons.length === 2) {
    reasonText = `You both ${reasons[0]} and ${reasons[1]}, making connecting easy.`;
  } else {
    reasonText = `You both ${reasons.slice(0, 2).join(", ")}, a strong foundation for connection.`;
  }

  // Ensure we have at least 3 matching interests for display
  if (matchingInterests.length < 3 && targetUser.interests.length > 0) {
    const remainingInterests = targetUser.interests.filter(
      (i) => !matchingInterests.some((mi) => mi.toLowerCase() === i.toLowerCase())
    );
    matchingInterests.push(...remainingInterests.slice(0, 3 - matchingInterests.length));
  }

  return {
    percentage,
    reason: reasonText,
    matchingInterests: matchingInterests.slice(0, 3),
  };
}

function extractActivityKeywords(text: string): string[] {
  const keywords = [
    "coffee",
    "movies",
    "books",
    "fitness",
    "gym",
    "yoga",
    "running",
    "hiking",
    "travel",
    "photography",
    "music",
    "art",
    "gaming",
    "cooking",
    "food",
    "restaurants",
  ];

  const lowerText = text.toLowerCase();
  return keywords.filter((kw) => lowerText.includes(kw));
}

function analyzeBioTone(bio: string): "deep" | "casual" | "neutral" {
  const deepWords = [
    "thoughtful",
    "meaningful",
    "deep",
    "philosophy",
    "books",
    "intellectual",
    "curious",
  ];
  const casualWords = [
    "chill",
    "hang",
    "fun",
    "casual",
    "relaxed",
    "easy-going",
    "laid-back",
  ];

  const lowerBio = bio.toLowerCase();
  const deepCount = deepWords.filter((w) => lowerBio.includes(w)).length;
  const casualCount = casualWords.filter((w) => lowerBio.includes(w)).length;

  if (deepCount > casualCount) return "deep";
  if (casualCount > deepCount) return "casual";
  return "neutral";
}

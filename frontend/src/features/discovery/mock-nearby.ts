export interface MockNearbyPerson {
  id: string;
  displayName: string;
  age: number;
  distanceLabel: string;
  distanceKm: number;
  interests: string[];
  bio: string;
  connectionStatus: "NONE" | "PENDING" | "FRIEND";
  avatarColor: string;
  pinXPercent: number;
  pinYPercent: number;
}

/**
 * Phase 1 UI preview data only.
 * Never represents live users or exact GPS positions.
 * Replaced by PostGIS ST_DWithin queries in Phases 4-5.
 */
export const MOCK_NEARBY_PEOPLE: MockNearbyPerson[] = [
  {
    id: "preview-aarav",
    displayName: "Aarav",
    age: 24,
    distanceLabel: "~1.2 km away",
    distanceKm: 1.2,
    interests: ["Tech", "Coffee", "Startups"],
    bio: "Building web products, exploring specialty coffee spots, and weekend cycling.",
    connectionStatus: "NONE",
    avatarColor: "bg-violet-100 text-violet-800",
    pinXPercent: 48,
    pinYPercent: 32,
  },
  {
    id: "preview-diya",
    displayName: "Diya",
    age: 23,
    distanceLabel: "~1.3 km away",
    distanceKm: 1.3,
    interests: ["Photography", "Music", "Travel"],
    bio: "Street photography enthusiast and indie music listener.",
    connectionStatus: "NONE",
    avatarColor: "bg-fuchsia-100 text-fuchsia-800",
    pinXPercent: 34,
    pinYPercent: 54,
  },
  {
    id: "preview-meera",
    displayName: "Meera",
    age: 22,
    distanceLabel: "~1.4 km away",
    distanceKm: 1.4,
    interests: ["Art", "Reading", "Coffee"],
    bio: "Book club organizer looking to meet fellow design & literature fans.",
    connectionStatus: "NONE",
    avatarColor: "bg-teal-100 text-teal-800",
    pinXPercent: 54,
    pinYPercent: 64,
  },
  {
    id: "preview-kabir",
    displayName: "Kabir",
    age: 24,
    distanceLabel: "~1.6 km away",
    distanceKm: 1.6,
    interests: ["Programming", "Gaming", "Fitness"],
    bio: "Full-stack engineer, badminton player, and casual board-gamer.",
    connectionStatus: "NONE",
    avatarColor: "bg-indigo-100 text-indigo-800",
    pinXPercent: 67,
    pinYPercent: 58,
  },
  {
    id: "preview-rohan",
    displayName: "Rohan",
    age: 25,
    distanceLabel: "~1.5 km away",
    distanceKm: 1.5,
    interests: ["Trekking", "Startups", "Photography"],
    bio: "Weekend trail runner and founder-in-residence.",
    connectionStatus: "NONE",
    avatarColor: "bg-emerald-100 text-emerald-800",
    pinXPercent: 24,
    pinYPercent: 72,
  },
  {
    id: "preview-priya",
    displayName: "Priya",
    age: 24,
    distanceLabel: "~1.8 km away",
    distanceKm: 1.8,
    interests: ["Photography", "Music", "Startups"],
    bio: "Product designer passionate about community meetups and live acoustic nights.",
    connectionStatus: "NONE",
    avatarColor: "bg-rose-100 text-rose-800",
    pinXPercent: 73,
    pinYPercent: 40,
  },
];


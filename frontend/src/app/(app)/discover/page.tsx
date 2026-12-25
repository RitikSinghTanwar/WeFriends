"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  Clock,
  Globe2,
  LayoutGrid,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  MoreVertical,
  Pencil,
  PenTool,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { DoodleLoader } from "@/components/ui/doodle-loader";
import {
  DropPinModal,
  type DropPinTargetPlace,
} from "@/components/discovery/drop-pin-modal";
import {
  SharePlaceModal,
  type ShareableLocationTarget,
} from "@/components/discovery/share-place-modal";
import { DoodleCanvasModal } from "@/components/doodle/doodle-canvas-modal";
import { MysterySketchModal } from "@/components/sketchmatch/mystery-sketch-modal";

const NearbyMap = dynamic(
  () => import("@/components/discovery/nearby-map").then((mod) => mod.NearbyMap),
  {
    ssr: false,
    loading: () => <DoodleLoader />,
  }
);
import { type StackProfileCardItem } from "@/components/discovery/profile-card-stack";
import { CompatibilityCardsView } from "@/components/discovery/compatibility-cards-view";
import { StoryBar } from "@/components/stories/story-bar";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { MOCK_NEARBY_PEOPLE } from "@/features/discovery/mock-nearby";
import { useCurrentUser } from "@/hooks/use-auth";
import {
  resolveCityApproxCoords,
  useForegroundLocation,
} from "@/hooks/use-foreground-location";
import { ApiError, userProfileHref } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import {
  fetchConversations,
  sendDoodleMessage,
  startOrGetConversation,
  upsertConversationInCache,
} from "@/services/chat";
import {
  createActivityPin,
  deleteActivityPin,
  fetchNearbyActivityPins,
  joinActivityPin,
  updateActivityPin,
  type ActivityPinDto,
  type PinCategory,
} from "@/services/pins";
import {
  fetchNearbyCards,
  fetchNearbyMap,
  fetchPeopleDirectory,
  reactToProfile,
  type NearbyMapMarkerDto,
  type NearbySearchResponse,
  type ProfileReactionType,
} from "@/services/discovery";
import {
  formatDistanceLabel,
  haversineMeters,
  searchGeoPlaces,
  type PlacePoiDto,
} from "@/services/geo";
import {
  acceptFriendRequest,
  fetchFriends,
  fetchReceivedFriendRequests,
  fetchSentFriendRequests,
  sendFriendRequest,
} from "@/services/friendship";
import { fetchLocationPreferences } from "@/services/location";
import { fetchInterestsCatalog, fetchMyProfile } from "@/services/profile";
import { useUiStore } from "@/store/ui-store";

const RADIUS_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: "1 km" },
  { value: 5, label: "5 km" },
  { value: 10, label: "10 km" },
  { value: 25, label: "25 km" },
  { value: 50, label: "50 km" },
  { value: 0, label: "All over" },
];

function formatRadiusLabel(radiusKm: number): string {
  return radiusKm <= 0 ? "All over" : `${radiusKm} km`;
}

function formatPinExpirySummary(expiresAtIso: string, nowMs: number): string {
  const expiryMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expiryMs)) return "Expires soon";
  const diffMin = Math.max(0, Math.round((expiryMs - nowMs) / 60_000));
  const remainingText =
    diffMin <= 1
      ? "<1m left"
      : diffMin >= 60
        ? `${Math.floor(diffMin / 60)}h ${diffMin % 60}m left`
        : `${diffMin}m left`;
  const istTime = new Date(expiryMs).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${remainingText} · Expires at ${istTime} IST`;
}

function formatPinCategoryBadge(category: string): { emoji: string; label: string } {
  switch (category) {
    case "CHAI_COFFEE":
      return { emoji: "☕", label: "Chai / Coffee" };
    case "SPORTS":
      return { emoji: "🏸", label: "Sports" };
    case "COWORK":
      return { emoji: "💻", label: "Co-work" };
    case "FOOD":
      return { emoji: "🍽️", label: "Food" };
    case "WALK_RUN":
      return { emoji: "🚶", label: "Walk / Run" };
    case "MUSIC":
      return { emoji: "🎵", label: "Music" };
    case "GAMING":
      return { emoji: "🎮", label: "Gaming" };
    case "STUDY":
      return { emoji: "📚", label: "Study" };
    case "MOVIES":
      return { emoji: "🎬", label: "Movies" };
    case "HANGOUT":
      return { emoji: "🧭", label: "Hangout" };
    case "CUSTOM":
      return { emoji: "✨", label: "Custom" };
    default:
      return { emoji: "✨", label: category };
  }
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export default function DiscoverPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const discoveryView = useUiStore((state) => state.discoveryView);
  const setDiscoveryView = useUiStore((state) => state.setDiscoveryView);
  const discoveryRadiusKm = useUiStore((state) => state.discoveryRadiusKm);
  const setDiscoveryRadiusKm = useUiStore((state) => state.setDiscoveryRadiusKm);
  const discoverySelectedInterest = useUiStore((state) => state.discoverySelectedInterest);
  const setDiscoverySelectedInterest = useUiStore((state) => state.setDiscoverySelectedInterest);
  const setDrawerOpen = useUiStore((state) => state.setNavDrawerOpen);
  const pushToast = useUiStore((state) => state.pushToast);

  const { data: currentUser } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);

  const [query, setQuery] = useState("");
  const [radiusKm, setRadiusKm] = [discoveryRadiusKm, setDiscoveryRadiusKm];
  const [selectedInterest, setSelectedInterest] = [discoverySelectedInterest, setDiscoverySelectedInterest];
  const [radiusMenuOpen, setRadiusMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedMarker, setSelectedMarker] = useState<NearbyMapMarkerDto | null>(null);
  const [selectedPin, setSelectedPin] = useState<ActivityPinDto | null>(null);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [pinNowMs, setPinNowMs] = useState<number>(() => Date.now());
  const [selectedPlace, setSelectedPlace] = useState<PlacePoiDto | null>(null);
  const [focusedPlace, setFocusedPlace] = useState<PlacePoiDto | null>(null);
  const [viewportCoords, setViewportCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropPinModalOpen, setDropPinModalOpen] = useState(false);
  const [pinPrefillLabel, setPinPrefillLabel] = useState<string | null>(null);
  const [pinTargetPlace, setPinTargetPlace] = useState<DropPinTargetPlace | null>(null);
  const [editingPin, setEditingPin] = useState<ActivityPinDto | null>(null);
  const [sharePlaceTarget, setSharePlaceTarget] =
    useState<ShareableLocationTarget | null>(null);
  const [doodleTarget, setDoodleTarget] = useState<{
    userId: string;
    displayName: string;
  } | null>(null);
  const [mysteryModalOpen, setMysteryModalOpen] = useState(false);
  const [focusMarker, setFocusMarker] = useState<NearbyMapMarkerDto | null>(null);
  const [cardDismissed, setCardDismissed] = useState(false);
  const pendingFocusUserIdRef = useRef<string | null>(null);

  const debouncedQuery = useDebouncedValue(query, 220);
  const debouncedRadius = useDebouncedValue(radiusKm, 140);

  const { data: myProfile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: fetchMyProfile,
    enabled: isAuthenticated,
    retry: false,
  });

  const { shareCurrentForegroundLocation, stopSharing, isUpdating, geoError } =
    useForegroundLocation(myProfile?.city ?? currentUser?.city);

  const fallbackCenter = useMemo(
    () => resolveCityApproxCoords(myProfile?.city ?? currentUser?.city),
    [myProfile?.city, currentUser?.city]
  );

  const { data: locationPrefs } = useQuery({
    queryKey: ["location-preferences"],
    queryFn: fetchLocationPreferences,
    enabled: isAuthenticated,
    retry: false,
  });

  const { data: catalog = [] } = useQuery({
    queryKey: ["interests-catalog"],
    queryFn: fetchInterestsCatalog,
    retry: false,
  });

  const sentRequestsQuery = useQuery({
    queryKey: ["friend-requests-sent"],
    queryFn: fetchSentFriendRequests,
    enabled: isAuthenticated,
    retry: false,
  });

  const receivedRequestsQuery = useQuery({
    queryKey: ["friend-requests-received"],
    queryFn: fetchReceivedFriendRequests,
    enabled: isAuthenticated,
    retry: false,
  });

  const friendsQuery = useQuery({
    queryKey: ["friends"],
    queryFn: fetchFriends,
    enabled: isAuthenticated,
    retry: false,
  });

  const friendIds = useMemo(
    () => new Set((friendsQuery.data ?? []).map((f) => f.userId)),
    [friendsQuery.data]
  );

  const sentTargetIds = useMemo(
    () => new Set((sentRequestsQuery.data ?? []).map((r) => r.userId)),
    [sentRequestsQuery.data]
  );

  const receivedRequestByUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of receivedRequestsQuery.data ?? []) {
      map.set(r.userId, r.requestId);
    }
    return map;
  }, [receivedRequestsQuery.data]);

  const connectMutation = useMutation({
    mutationFn: async (person: { userId: string; displayName: string }) => {
      const incomingReqId = receivedRequestByUserId.get(person.userId);
      if (incomingReqId) {
        return acceptFriendRequest(incomingReqId);
      }
      return sendFriendRequest(person.userId);
    },
    onSuccess: async (view) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["friend-requests-sent"] }),
        queryClient.invalidateQueries({ queryKey: ["friend-requests-received"] }),
        queryClient.invalidateQueries({ queryKey: ["friends"] }),
        queryClient.invalidateQueries({ queryKey: ["nearby-cards"] }),
        queryClient.invalidateQueries({ queryKey: ["relationship-status"] }),
        queryClient.invalidateQueries({ queryKey: ["conversations"] }),
      ]);
      pushToast({
        title:
          view.status === "ACCEPTED"
            ? `Connected with ${view.displayName}`
            : `Request sent to ${view.displayName}`,
      });
    },
    onError: (err) => {
      pushToast({
        title: "Connection failed",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const isGlobalScope = radiusKm === 0;
  const debouncedIsGlobal = debouncedRadius === 0;

  const canQueryLiveDiscovery =
    isAuthenticated &&
    Boolean(locationPrefs?.sharingEnabled) &&
    Boolean(locationPrefs?.hasActiveLocation);

  const canLoadDiscoveryData =
    isAuthenticated && (debouncedIsGlobal || canQueryLiveDiscovery);

  const nearbyCardsQuery = useQuery({
    queryKey: ["nearby-cards", debouncedRadius, selectedInterest, debouncedQuery],
    queryFn: () =>
      fetchNearbyCards({
        radiusKm: debouncedRadius,
        interest: selectedInterest,
        query: debouncedQuery,
        size: debouncedIsGlobal ? 60 : 30,
      }),
    enabled: canLoadDiscoveryData && discoveryView === "cards",
    retry: false,
  });

  const nearbyMapQuery = useQuery({
    queryKey: ["nearby-map", debouncedRadius, selectedInterest, debouncedQuery],
    queryFn: () =>
      fetchNearbyMap({
        radiusKm: debouncedRadius,
        interest: selectedInterest,
        query: debouncedQuery,
        size: debouncedIsGlobal ? 60 : 50,
      }),
    enabled: canLoadDiscoveryData && discoveryView === "map",
    retry: false,
  });

  const mapPeopleSearchQuery = useQuery({
    queryKey: ["map-people-search", debouncedQuery],
    queryFn: () =>
      fetchPeopleDirectory({
        query: debouncedQuery,
        size: 12,
      }),
    enabled:
      isAuthenticated &&
      discoveryView === "map" &&
      debouncedQuery.trim().length > 0,
    retry: false,
  });

  const searchBiasLat =
    viewportCoords?.lat ?? nearbyMapQuery.data?.centerLatitude ?? fallbackCenter.latitude;
  const searchBiasLng =
    viewportCoords?.lng ?? nearbyMapQuery.data?.centerLongitude ?? fallbackCenter.longitude;

  const mapPlacesSearchQuery = useQuery({
    queryKey: [
      "map-places-search",
      debouncedQuery,
      Math.round(searchBiasLat * 100) / 100,
      Math.round(searchBiasLng * 100) / 100,
    ],
    queryFn: () => searchGeoPlaces(debouncedQuery, searchBiasLat, searchBiasLng),
    enabled:
      isAuthenticated &&
      discoveryView === "map" &&
      debouncedQuery.trim().length >= 2,
    retry: false,
  });

  const sortedSearchedPlaces = useMemo(() => {
    const raw = mapPlacesSearchQuery.data ?? [];
    return [...raw].sort(
      (a, b) =>
        haversineMeters(searchBiasLat, searchBiasLng, a.latitude, a.longitude) -
        haversineMeters(searchBiasLat, searchBiasLng, b.latitude, b.longitude)
    );
  }, [mapPlacesSearchQuery.data, searchBiasLat, searchBiasLng]);

  const activityPinsQuery = useQuery({
    queryKey: ["activity-pins", debouncedRadius],
    queryFn: () => fetchNearbyActivityPins(debouncedRadius),
    enabled: isAuthenticated && discoveryView === "map",
    retry: false,
  });

  const dropPinMutation = useMutation({
    mutationFn: async (payload: {
      title: string;
      category: PinCategory;
      areaLabel?: string;
      latitude?: number;
      longitude?: number;
      durationMinutes: number;
      maxParticipants: number;
    }) => {
      if (payload.latitude != null && payload.longitude != null) {
        return createActivityPin({
          title: payload.title,
          category: payload.category,
          areaLabel: payload.areaLabel,
          durationMinutes: payload.durationMinutes,
          maxParticipants: payload.maxParticipants,
          latitude: payload.latitude,
          longitude: payload.longitude,
        });
      }
      const center = await new Promise<{ latitude: number; longitude: number }>(
        (resolve) => {
          if (
            typeof navigator !== "undefined" &&
            "geolocation" in navigator &&
            typeof window !== "undefined" &&
            window.isSecureContext
          ) {
            navigator.geolocation.getCurrentPosition(
              (pos) =>
                resolve({
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                }),
              () => resolve({ latitude: mapCenterLat, longitude: mapCenterLng }),
              { timeout: 4500 }
            );
          } else {
            resolve({ latitude: mapCenterLat, longitude: mapCenterLng });
          }
        }
      );
      return createActivityPin({
        title: payload.title,
        category: payload.category,
        areaLabel: payload.areaLabel,
        durationMinutes: payload.durationMinutes,
        maxParticipants: payload.maxParticipants,
        latitude: center.latitude,
        longitude: center.longitude,
      });
    },
    onSuccess: async (pin) => {
      setDropPinModalOpen(false);
      setPinPrefillLabel(null);
      setPinTargetPlace(null);
      setFocusedPlace(null);
      setSelectedPlace(null);
      setSelectedPin(pin);
      setCardDismissed(true);
      await queryClient.invalidateQueries({ queryKey: ["activity-pins"] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      pushToast({
        title: "Activity Pin is live!",
        description: "People nearby can tap I'm in to join your mini thread.",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not drop pin",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const updatePinMutation = useMutation({
    mutationFn: ({
      pinId,
      payload,
    }: {
      pinId: string;
      payload: {
        title: string;
        category: PinCategory;
        areaLabel?: string;
        latitude?: number;
        longitude?: number;
        durationMinutes: number;
        maxParticipants: number;
      };
    }) => updateActivityPin(pinId, payload),
    onSuccess: async (pin) => {
      setDropPinModalOpen(false);
      setEditingPin(null);
      setPinPrefillLabel(null);
      setPinTargetPlace(null);
      setSelectedPin(pin);
      await queryClient.invalidateQueries({ queryKey: ["activity-pins"] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      pushToast({ title: "Activity Pin updated", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not update pin",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const joinPinMutation = useMutation({
    mutationFn: (pin: ActivityPinDto) => joinActivityPin(pin.id),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ["activity-pins"] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (res.conversationId) {
        const list = await fetchConversations().catch(() => []);
        const matched = list.find((c) => c.id === res.conversationId);
        if (matched) upsertConversationInCache(queryClient, matched);
        router.push(`/chats?conversationId=${res.conversationId}`);
      } else {
        pushToast({ title: "You're in!" });
      }
    },
    onError: (err) => {
      pushToast({
        title: "Could not join activity",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const deletePinMutation = useMutation({
    mutationFn: ({ pinId }: { pinId: string; conversationId?: string | null }) =>
      deleteActivityPin(pinId),
    onSuccess: async (_res, vars) => {
      setPinMenuOpen(false);
      setSelectedPin(null);
      await queryClient.invalidateQueries({ queryKey: ["activity-pins"] });
      await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      if (vars.conversationId) {
        queryClient.removeQueries({
          queryKey: ["conversation-messages", vars.conversationId],
        });
      }
      pushToast({ title: "Activity Pin & group deleted", variant: "info" });
    },
    onError: (err) => {
      pushToast({
        title: "Could not delete pin",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  useEffect(() => {
    if (!selectedPin) return;
    const timer = setInterval(() => {
      setPinNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(timer);
  }, [selectedPin]);

  const sendDoodleIcebreakerMutation = useMutation({
    mutationFn: async ({
      targetUserId,
      doodlePayload,
    }: {
      targetUserId: string;
      displayName: string;
      doodlePayload: string;
    }) => {
      const conv = await startOrGetConversation(targetUserId);
      upsertConversationInCache(queryClient, conv);
      await sendDoodleMessage(conv.id, doodlePayload);
      return conv;
    },
    onSuccess: (conv, vars) => {
      setDoodleTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
      pushToast({
        title: `Sent a Doodle to ${vars.displayName}!`,
        description: "Tap to open chat.",
        href: `/chats?conversationId=${conv.id}`,
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not send Doodle",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  useEffect(() => {
    const pendingId = pendingFocusUserIdRef.current;
    if (!pendingId) return;
    const markers = nearbyMapQuery.data?.markers;
    if (!markers) return;
    const match = markers.find((m) => m.userId === pendingId);
    pendingFocusUserIdRef.current = null;
    if (match) {
      const timer = setTimeout(() => {
        setCardDismissed(false);
        setSelectedMarker(match);
        setFocusMarker(match);
      }, 0);
      return () => clearTimeout(timer);
    }
    router.push(userProfileHref(pendingId));
  }, [nearbyMapQuery.data?.markers, router]);

  const reactionMutation = useMutation({
    mutationFn: ({
      targetUserId,
      reaction,
    }: {
      targetUserId: string;
      displayName: string;
      reaction: ProfileReactionType;
    }) => reactToProfile(targetUserId, reaction),
    onSuccess: (res) => {
      queryClient.setQueryData<NearbySearchResponse>(
        ["nearby-cards", debouncedRadius, selectedInterest, debouncedQuery],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: prev.items.map((item) =>
              item.userId === res.targetUserId
                ? { ...item, viewerReaction: res.reaction }
                : item
            ),
          };
        }
      );
      void queryClient.invalidateQueries({
        queryKey: ["public-profile", res.targetUserId],
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not save reaction",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const messageUserMutation = useMutation({
    mutationFn: (person: { userId: string; displayName: string }) =>
      startOrGetConversation(person.userId),
    onSuccess: (conv) => {
      upsertConversationInCache(queryClient, conv);
      router.push(`/chats?conversationId=${conv.id}`);
    },
    onError: (err) => {
      pushToast({
        title: "Cannot open chat",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  const quickChips = useMemo(() => {
    const names = catalog.map((i) => i.name);
    const source =
      names.length > 0
        ? names
        : ["Technology", "Music", "Coffee", "Photography", "Travel", "Startups"];
    return source.slice(0, 6);
  }, [catalog]);

  const allInterestOptions = useMemo(() => {
    const names = catalog.map((i) => i.name);
    return names.length > 0
      ? ["All", ...names]
      : ["All", "Technology", "Music", "Coffee", "Photography", "Travel", "Startups"];
  }, [catalog]);

  const previewMarkers: NearbyMapMarkerDto[] = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const interest = discoverySelectedInterest;
    const radius = debouncedRadius;
    return MOCK_NEARBY_PEOPLE.filter((p) => {
      if (radius > 0 && p.distanceKm > radius) return false;
      if (
        interest !== "All" &&
        !p.interests.some((i) => i.toLowerCase() === interest.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        (p.city?.toLowerCase().includes(q) ?? false) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    }).map((p, idx) => ({
      userId: p.id,
      displayName: p.displayName,
      age: p.age,
      approximateLatitude: fallbackCenter.latitude + (idx - 2.3) * (radius === 0 ? 1.8 : 0.0055),
      approximateLongitude: fallbackCenter.longitude + ((idx % 3) - 1) * (radius === 0 ? 2.4 : 0.0075),
      distanceLabel: radius === 0 && p.city ? `${p.city}, India` : p.distanceLabel,
      avatarUrl: null,
      sharedInterests: p.interests.slice(0, 2),
    }));
  }, [debouncedQuery, debouncedRadius, discoverySelectedInterest, fallbackCenter]);

  const previewStackItems: StackProfileCardItem[] = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const interest = discoverySelectedInterest;
    const radius = debouncedRadius;
    return MOCK_NEARBY_PEOPLE.filter((p) => {
      if (radius > 0 && p.distanceKm > radius) return false;
      if (
        interest !== "All" &&
        !p.interests.some((i) => i.toLowerCase() === interest.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        (p.city?.toLowerCase().includes(q) ?? false) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    }).map((p) => ({
      userId: p.id,
      displayName: p.displayName,
      age: p.age,
      gender: p.gender,
      city: p.city,
      areaLabel: p.areaLabel,
      profession: p.profession,
      education: p.education,
      languages: p.languages,
      availabilityStatus: p.availabilityStatus,
      distanceLabel: p.distanceLabel,
      bio: p.bio,
      interests: p.interests,
      sharedInterests: p.interests.slice(0, 2),
      avatarFallbackClass: p.avatarColor,
      profileHref: "/register",
    }));
  }, [debouncedQuery, debouncedRadius, discoverySelectedInterest]);

  const liveStackItems: StackProfileCardItem[] = useMemo(() => {
    return (nearbyCardsQuery.data?.items ?? []).map((person) => ({
      userId: person.userId,
      displayName: person.displayName,
      age: person.age,
      gender: person.gender,
      distanceLabel: person.distanceLabel,
      areaLabel: person.areaLabel,
      city: person.city,
      bio: person.bio,
      avatarUrl: person.avatarUrl,
      interests: person.interests,
      sharedInterests: person.sharedInterests,
      availabilityStatus: person.availabilityStatus,
      profession: person.profession,
      education: person.education,
      languages: person.languages,
      isFriend: person.isFriend,
      viewerReaction: person.viewerReaction ?? null,
      profileHref: userProfileHref(person.userId),
    }));
  }, [nearbyCardsQuery.data?.items]);

  const activeMarkers = useMemo(() => {
    if (canLoadDiscoveryData) return nearbyMapQuery.data?.markers ?? [];
    if (isAuthenticated) return [];
    return previewMarkers;
  }, [canLoadDiscoveryData, isAuthenticated, nearbyMapQuery.data?.markers, previewMarkers]);

  const mapCenterLat = canLoadDiscoveryData
    ? nearbyMapQuery.data?.centerLatitude ?? fallbackCenter.latitude
    : fallbackCenter.latitude;
  const mapCenterLng = canLoadDiscoveryData
    ? nearbyMapQuery.data?.centerLongitude ?? fallbackCenter.longitude
    : fallbackCenter.longitude;

  const displayedMarker = useMemo(() => {
    if (cardDismissed) return null;
    if (selectedMarker && activeMarkers.some((m) => m.userId === selectedMarker.userId)) {
      return selectedMarker;
    }
    return activeMarkers[0] ?? null;
  }, [activeMarkers, selectedMarker, cardDismissed]);

  const handleToggleLocation = () => {
    if (!isAuthenticated) {
      pushToast({ title: "Sign in to share your location", variant: "info" });
      return;
    }
    if (canQueryLiveDiscovery) {
      stopSharing();
    } else {
      shareCurrentForegroundLocation();
    }
  };

  const handlePreviewConnect = (person: { userId: string; displayName: string }) => {
    pushToast({
      title: `Sign in to connect with ${person.displayName}`,
      variant: "info",
    });
  };

  const renderConnectState = (marker: NearbyMapMarkerDto) => {
    if (!isAuthenticated) {
      return { label: "Connect", disabled: false, action: () => handlePreviewConnect(marker) };
    }
    const isFriend = friendIds.has(marker.userId);
    const hasIncoming = receivedRequestByUserId.has(marker.userId);
    const hasSent = sentTargetIds.has(marker.userId);
    const label = isFriend
      ? "Friends"
      : hasIncoming
        ? "Accept"
        : hasSent
          ? "Requested"
          : "Connect";
    return {
      label,
      disabled: isFriend || hasSent || connectMutation.isPending,
      action: () => connectMutation.mutate(marker),
    };
  };

  const chipDisplayName = (name: string) =>
    name === "Technology" ? "Tech" : name;

  const filterChipRow = (
    <div className="relative flex w-full items-center gap-1.5" data-testid="discovery-filter-bar">
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setRadiusMenuOpen((v) => !v)}
          data-testid="radius-dropdown-trigger"
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-2xs transition active:scale-95",
            "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
          )}
        >
          {isGlobalScope && <Globe2 className="h-3.5 w-3.5" />}
          <span>{formatRadiusLabel(radiusKm)}</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        {radiusMenuOpen && (
          <div className="absolute left-0 top-9 z-40 flex min-w-[128px] flex-col gap-0.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-1.5 shadow-xl backdrop-blur-md">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setRadiusKm(opt.value);
                  setRadiusMenuOpen(false);
                }}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap transition",
                  radiusKm === opt.value
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                )}
              >
                <span>{opt.label}</span>
                {opt.value === 0 && <Globe2 className="h-3 w-3 shrink-0" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map/Cards toggle — right after radius dropdown */}
      <button
        type="button"
        onClick={() => setDiscoveryView(discoveryView === "map" ? "cards" : "map")}
        aria-label={discoveryView === "map" ? "Switch to Cards" : "Switch to Map"}
        data-testid="toggle-discovery-view"
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-muted)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] shadow-2xs transition active:scale-95 hover:bg-[#e8eaef] dark:hover:bg-[var(--border)]"
      >
        {discoveryView === "map" ? (
          <><LayoutGrid className="h-3.5 w-3.5" />Cards</>
        ) : (
          <><MapIcon className="h-3.5 w-3.5" />Map</>
        )}
      </button>

      {/* Mystery Sketch Match entry button */}
      <button
        type="button"
        onClick={() => {
          if (!isAuthenticated) {
            pushToast({
              title: "Sign in to play Mystery Draw",
              description: "Draw 35s with someone nearby before revealing profiles!",
              variant: "info",
            });
            return;
          }
          setMysteryModalOpen(true);
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--primary)]/14 px-3.5 py-1.5 text-xs font-semibold text-[var(--primary)] shadow-2xs ring-1 ring-[var(--primary)]/25 transition active:scale-95 hover:bg-[var(--primary)]/22"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Mystery Draw
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {quickChips.map((chip) => {
          const active = selectedInterest.toLowerCase() === chip.toLowerCase();
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setSelectedInterest(active ? "All" : chip)}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium shadow-2xs transition active:scale-95",
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[#e8eaef] dark:hover:bg-[var(--border)]"
              )}
            >
              {chipDisplayName(chip)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const mapSearchSuggestions = useMemo(() => {
    const trimmed = debouncedQuery.trim();
    if (!trimmed) return [];
    const markerById = new Map(activeMarkers.map((m) => [m.userId, m]));
    const items: Array<{
      userId: string;
      displayName: string;
      avatarUrl: string | null | undefined;
      gender: string | null | undefined;
      subtitle: string;
      marker: NearbyMapMarkerDto | null;
    }> = [];
    const seen = new Set<string>();

    for (const marker of activeMarkers) {
      seen.add(marker.userId);
      items.push({
        userId: marker.userId,
        displayName: marker.displayName,
        avatarUrl: marker.avatarUrl,
        gender: marker.gender,
        subtitle: marker.distanceLabel,
        marker,
      });
    }

    for (const person of mapPeopleSearchQuery.data?.items ?? []) {
      if (seen.has(person.userId)) continue;
      seen.add(person.userId);
      const locText = [person.areaLabel, person.city].filter(Boolean).join(", ");
      const marker = markerById.get(person.userId) ?? null;
      items.push({
        userId: person.userId,
        displayName: person.displayName,
        avatarUrl: person.avatarUrl,
        gender: person.gender,
        subtitle: locText || "Doodle member",
        marker,
      });
    }

    return items.slice(0, 8);
  }, [activeMarkers, debouncedQuery, mapPeopleSearchQuery.data?.items]);

  const handleSelectMapSuggestion = (item: (typeof mapSearchSuggestions)[number]) => {
    setSearchFocused(false);
    if (item.marker) {
      setCardDismissed(false);
      setSelectedMarker(item.marker);
      setFocusMarker(item.marker);
      return;
    }
    if (radiusKm !== 0) {
      pendingFocusUserIdRef.current = item.userId;
      setRadiusKm(0);
      return;
    }
    router.push(userProfileHref(item.userId));
  };

  if (discoveryView === "map") {
    const isLocationOn = canQueryLiveDiscovery || !isAuthenticated;
    const activePins = activityPinsQuery.data ?? [];
    const activePinCard = selectedPin
      ? (activePins.find((p) => p.id === selectedPin.id) ?? selectedPin)
      : null;

    return (
      <div className="absolute inset-0 h-full w-full overflow-hidden">
        <NearbyMap
          centerLatitude={mapCenterLat}
          centerLongitude={mapCenterLng}
          radiusKm={radiusKm}
          markers={activeMarkers}
          selectedMarkerId={activePinCard || selectedPlace ? null : (displayedMarker?.userId ?? null)}
          focusMarker={focusMarker}
          focusedPlace={focusedPlace}
          activityPins={activePins}
          selectedPinId={activePinCard?.id ?? null}
          onSelectPin={(pin) => {
            setSelectedPlace(null);
            setFocusedPlace(null);
            setPinMenuOpen(false);
            setSelectedPin(pin);
            setCardDismissed(true);
          }}
          onSelectMarker={(marker) => {
            setSelectedPlace(null);
            setFocusedPlace(null);
            setPinMenuOpen(false);
            setSelectedPin(null);
            setCardDismissed(false);
            setSelectedMarker(marker);
            setFocusMarker(marker);
          }}
          placesEnabled={isAuthenticated}
          onViewportChange={(lat, lng) => {
            setViewportCoords({ lat, lng });
          }}
          onSelectPlace={(place) => {
            setPinMenuOpen(false);
            setSelectedPin(null);
            setCardDismissed(true);
            setSelectedPlace(place);
            setFocusedPlace(place);
          }}
          onDropPin={() => {
            if (!isAuthenticated) {
              pushToast({
                title: "Sign in to drop an Activity Pin",
                variant: "info",
              });
              return;
            }
            setPinPrefillLabel(null);
            setPinTargetPlace(null);
            setDropPinModalOpen(true);
          }}
          fullScreen
        />

        {/* Top Floating HUD */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2 sm:inset-x-5 sm:top-5">
          {/* Row 1: Hamburger + Search on Left, Location Icon + Avatar on Right */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="pointer-events-auto relative flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]/92 text-[var(--foreground)] shadow-lg shadow-violet-950/10 backdrop-blur-md transition active:scale-95 hover:bg-[var(--surface)]"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="flex h-11 min-w-0 flex-1 items-center rounded-2xl border border-[var(--border)] bg-[var(--surface)]/92 px-3 shadow-lg shadow-violet-950/10 backdrop-blur-md">
                <Search className="mr-2 h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search people, shops, parks, or places..."
                  aria-label="Search users, shops, parks, or places"
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setSearchFocused(false);
                    }}
                    aria-label="Clear search"
                    className="mr-1 rounded-full p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <span className="mx-1.5 h-5 w-px bg-[var(--border)]" />
                <button
                  type="button"
                  onClick={() => setFilterOpen(true)}
                  aria-label="Open filters"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--muted-foreground)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)]"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>

              {searchFocused && debouncedQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-13 z-40 max-h-80 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]/98 p-2 shadow-2xl backdrop-blur-xl">
                  {(mapPeopleSearchQuery.isFetching || mapPlacesSearchQuery.isFetching) &&
                  mapSearchSuggestions.length === 0 &&
                  sortedSearchedPlaces.length === 0 ? (
                    <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--muted-foreground)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Searching people & places...
                    </div>
                  ) : mapSearchSuggestions.length === 0 &&
                    sortedSearchedPlaces.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-[var(--muted-foreground)]">
                      No users, shops, or places matched &ldquo;{debouncedQuery.trim()}&rdquo;
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {sortedSearchedPlaces.length > 0 && (
                        <div>
                          <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                            Nearby Places & Shops
                          </p>
                          {sortedSearchedPlaces.map((place) => (
                            <button
                              key={place.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setSearchFocused(false);
                                setPinMenuOpen(false);
                                setSelectedPin(null);
                                setCardDismissed(true);
                                setSelectedPlace(place);
                                setFocusedPlace(place);
                              }}
                              className="flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-[var(--surface-muted)]"
                            >
                              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                <MapPin className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--foreground)]">
                                  {place.name}
                                </p>
                                <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--muted-foreground)]">
                                  {place.tagLabel}
                                  {place.subtitle ? ` · ${place.subtitle}` : ""}
                                </p>
                              </div>
                              <span className="mt-0.5 shrink-0 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                {formatDistanceLabel(
                                  haversineMeters(
                                    searchBiasLat,
                                    searchBiasLng,
                                    place.latitude,
                                    place.longitude
                                  )
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {mapSearchSuggestions.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                            People
                          </p>
                          {mapSearchSuggestions.map((item) => (
                            <button
                              key={item.userId}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectMapSuggestion(item);
                              }}
                              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-[var(--surface-muted)]"
                            >
                              <Avatar
                                userId={item.userId}
                                src={item.avatarUrl}
                                name={item.displayName}
                                gender={item.gender}
                                className="h-8 w-8 shrink-0 text-[11px]"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                                  {item.displayName}
                                </p>
                                <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                                  {item.subtitle}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted-foreground)]">
                                {item.marker ? "On map" : "View"}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Theme-matched Location Icon Button (green when Location On) */}
            <div className="pointer-events-auto flex shrink-0 items-center">
              <button
                type="button"
                onClick={handleToggleLocation}
                disabled={isUpdating}
                aria-label={isLocationOn ? "Location sharing is on" : "Location sharing is off"}
                title={isLocationOn ? "Location: On" : "Location: Off"}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-2xl border backdrop-blur-md transition active:scale-95",
                  isLocationOn
                    ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
                    : "border-[var(--border)] bg-[var(--surface)]/92 text-[var(--muted-foreground)] shadow-lg shadow-violet-950/10 hover:text-[var(--foreground)]"
                )}
              >
                {isUpdating ? (
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                ) : (
                  <MapPin
                    className={cn(
                      "h-5 w-5 transition",
                      isLocationOn && "drop-shadow-[0_0_6px_rgba(16,185,129,0.75)]"
                    )}
                  />
                )}
              </button>
            </div>
          </div>

          {/* Row 2: Full-width static filter chip strip */}
          <div className="pointer-events-auto w-full">{filterChipRow}</div>
        </div>

        {/* Geo Error Notice (only when an error exists) */}
        {geoError && (
          <div className="pointer-events-auto absolute left-3 top-28 z-20 rounded-full border border-rose-200 dark:border-rose-900 bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 shadow-md sm:left-5">
            {geoError}
          </div>
        )}

        {/* Selected Local Place (OSM POI / Searched Place) Card */}
        {selectedPlace && !activePinCard && (
          <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-24 sm:left-6 sm:right-auto sm:w-96">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--foreground)]">
                      {selectedPlace.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                      {selectedPlace.tagLabel}
                      {selectedPlace.subtitle ? ` · ${selectedPlace.subtitle}` : ""} ·{" "}
                      {formatDistanceLabel(
                        haversineMeters(
                          searchBiasLat,
                          searchBiasLng,
                          selectedPlace.latitude,
                          selectedPlace.longitude
                        )
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlace(null);
                    setFocusedPlace(null);
                  }}
                  aria-label="Close place details"
                  className="rounded-full p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                {isAuthenticated && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSharePlaceTarget({
                        name: selectedPlace.name,
                        subtitle: selectedPlace.subtitle || selectedPlace.tagLabel,
                        latitude: selectedPlace.latitude,
                        longitude: selectedPlace.longitude,
                      });
                    }}
                    className="rounded-full px-3.5"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share to Chat
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    if (!isAuthenticated) {
                      pushToast({
                        title: "Sign in to drop an Activity Pin",
                        variant: "info",
                      });
                      return;
                    }
                    setPinTargetPlace({
                      name: selectedPlace.name,
                      latitude: selectedPlace.latitude,
                      longitude: selectedPlace.longitude,
                    });
                    setPinPrefillLabel(selectedPlace.name);
                    setSelectedPlace(null);
                    setDropPinModalOpen(true);
                  }}
                  className="rounded-full px-4"
                >
                  Drop Pin Here
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Selected Expiring Activity Pin Card */}
        {activePinCard && (() => {
          const catBadge = formatPinCategoryBadge(activePinCard.category);
          const remainingSpots = Math.max(
            0,
            activePinCard.maxParticipants - activePinCard.participantCount
          );
          const cleanArea = activePinCard.areaLabel?.trim() || "";
          const showDist =
            activePinCard.distanceLabel &&
            activePinCard.distanceLabel !== "Spot pin" &&
            activePinCard.distanceLabel.toLowerCase() !== cleanArea.toLowerCase();

          return (
            <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-24 sm:left-6 sm:right-auto sm:w-96">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-xl backdrop-blur-md">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      userId={activePinCard.creatorId}
                      src={activePinCard.creatorAvatarUrl}
                      name={activePinCard.creatorDisplayName}
                      gender={activePinCard.creatorGender}
                      className="h-10 w-10 shrink-0 text-xs"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-[var(--foreground)]">
                          {activePinCard.title}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--primary)]/12 px-2 py-0.5 text-[10px] font-semibold text-[var(--primary)]">
                          <span>{catBadge.emoji}</span>
                          <span>{catBadge.label}</span>
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">
                        {activePinCard.creatorDisplayName}
                        {cleanArea ? ` · 📍 ${cleanArea}` : ""}
                        {showDist ? ` · ${activePinCard.distanceLabel}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setPinMenuOpen((prev) => !prev)}
                        aria-label="Pin options"
                        className="rounded-full p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      {pinMenuOpen && (
                        <div className="absolute right-0 top-8 z-30 min-w-[152px] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl">
                          <button
                            type="button"
                            onClick={() => {
                              setPinMenuOpen(false);
                              setSharePlaceTarget({
                                name: cleanArea
                                  ? `${activePinCard.title} (${cleanArea})`
                                  : activePinCard.title,
                                subtitle: `${activePinCard.creatorDisplayName} · ${activePinCard.distanceLabel}`,
                                latitude: activePinCard.approximateLatitude,
                                longitude: activePinCard.approximateLongitude,
                              });
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                          >
                            <Share2 className="h-3.5 w-3.5 text-[var(--primary)]" />
                            Share to Chat
                          </button>
                          {activePinCard.mine && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPinMenuOpen(false);
                                  setEditingPin(activePinCard);
                                  setPinTargetPlace(null);
                                  setPinPrefillLabel(activePinCard.areaLabel ?? null);
                                  setDropPinModalOpen(true);
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[var(--primary)]" />
                                Edit Pin
                              </button>
                              <button
                                type="button"
                                disabled={deletePinMutation.isPending}
                                onClick={() =>
                                  deletePinMutation.mutate({
                                    pinId: activePinCard.id,
                                    conversationId: activePinCard.conversationId,
                                  })
                                }
                                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Pin
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPinMenuOpen(false);
                        setSelectedPin(null);
                      }}
                      aria-label="Close activity pin"
                      className="rounded-full p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    {formatPinExpirySummary(activePinCard.expiresAt, pinNowMs)}
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 font-medium text-[var(--foreground)]">
                      <Users className="h-3 w-3 text-[var(--primary)]" />
                      {activePinCard.participantCount}/{activePinCard.maxParticipants} members
                      {remainingSpots > 0 ? ` (${remainingSpots} left)` : " (Full)"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-3 w-3" />
                      {cleanArea ? "Spot pin" : "~500m zone"}
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    disabled={joinPinMutation.isPending}
                    onClick={() => {
                      if (activePinCard.joinedByViewer && activePinCard.conversationId) {
                        router.push(`/chats?conversationId=${activePinCard.conversationId}`);
                        return;
                      }
                      joinPinMutation.mutate(activePinCard);
                    }}
                    className="shrink-0 rounded-full px-4"
                  >
                    {activePinCard.joinedByViewer ? "Open Thread" : "I'm in"}
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Authenticated but Location Off Prompt Pill (hidden in All over mode) */}
        {isAuthenticated && !canQueryLiveDiscovery && !isGlobalScope && !activePinCard && !selectedPlace && (
          <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-24 sm:left-6 sm:right-auto sm:w-80">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-xl shadow-violet-950/15 backdrop-blur-md">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                  Location is off
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Turn on or switch to All over
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setRadiusKm(0)}
                >
                  All over
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={shareCurrentForegroundLocation}
                  disabled={isUpdating}
                >
                  {isUpdating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="h-3.5 w-3.5" />
                  )}
                  Enable
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Left Selected User Card matching reference UI */}
        {displayedMarker && !activePinCard && !selectedPlace && (!isAuthenticated || canLoadDiscoveryData) && (
          <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-24 sm:left-6 sm:right-auto sm:w-80">
            {(() => {
              const connect = renderConnectState(displayedMarker);
              return (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-xl shadow-violet-950/15 backdrop-blur-md transition-all">
                  <div className="flex items-center justify-between gap-2.5">
                    <Link
                      href={isAuthenticated ? userProfileHref(displayedMarker.userId) : "/login"}
                      className="flex min-w-0 items-center gap-3"
                    >
                      <Avatar
                        userId={displayedMarker.userId}
                        src={displayedMarker.avatarUrl}
                        name={displayedMarker.displayName}
                        gender={displayedMarker.gender}
                        className="h-12 w-12 shrink-0 text-sm ring-2 ring-violet-100"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[var(--foreground)]">
                          {displayedMarker.displayName}
                          {displayedMarker.age != null ? `, ${displayedMarker.age}` : ""}
                        </p>
                        <p className="truncate text-xs text-[var(--muted-foreground)]">
                          {displayedMarker.distanceLabel}
                        </p>
                      </div>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      {isAuthenticated && (
                        <button
                          type="button"
                          onClick={() =>
                            setDoodleTarget({
                              userId: displayedMarker.userId,
                              displayName: displayedMarker.displayName,
                            })
                          }
                          aria-label={`Send a Doodle to ${displayedMarker.displayName}`}
                          title="Send a Doodle icebreaker"
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--primary)] transition hover:brightness-95 active:scale-95"
                        >
                          <PenTool className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        disabled={connect.disabled}
                        onClick={connect.action}
                        className="rounded-full px-4"
                      >
                        {connect.label}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setCardDismissed(true)}
                        aria-label="Close preview card"
                        className="rounded-full p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {displayedMarker.sharedInterests.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {displayedMarker.sharedInterests.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--primary)]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Filter Modal */}
        <DiscoveryFilterModal
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          radiusKm={radiusKm}
          setRadiusKm={setRadiusKm}
          selectedInterest={selectedInterest}
          setSelectedInterest={setSelectedInterest}
          interestOptions={allInterestOptions}
          discoveryView={discoveryView}
          setDiscoveryView={setDiscoveryView}
        />

        <DropPinModal
          key={
            dropPinModalOpen
              ? `${editingPin?.id ?? pinTargetPlace?.name ?? pinPrefillLabel ?? "open"}`
              : "closed"
          }
          open={dropPinModalOpen}
          defaultAreaLabel={
            pinPrefillLabel ?? myProfile?.areaLabel ?? myProfile?.city ?? currentUser?.city
          }
          targetPlace={pinTargetPlace}
          editingPin={editingPin}
          mapCenterLat={searchBiasLat}
          mapCenterLng={searchBiasLng}
          submitting={dropPinMutation.isPending || updatePinMutation.isPending}
          onClose={() => {
            setDropPinModalOpen(false);
            setEditingPin(null);
            setPinPrefillLabel(null);
            setPinTargetPlace(null);
          }}
          onSubmit={(payload) => {
            if (editingPin) {
              updatePinMutation.mutate({ pinId: editingPin.id, payload });
            } else {
              dropPinMutation.mutate(payload);
            }
          }}
        />

        <SharePlaceModal
          key={sharePlaceTarget?.name ?? "closed"}
          open={Boolean(sharePlaceTarget)}
          place={sharePlaceTarget}
          onClose={() => setSharePlaceTarget(null)}
        />

        <DoodleCanvasModal
          open={Boolean(doodleTarget)}
          recipientName={doodleTarget?.displayName}
          sending={sendDoodleIcebreakerMutation.isPending}
          onClose={() => setDoodleTarget(null)}
          onSend={(doodlePayload) => {
            if (!doodleTarget) return;
            sendDoodleIcebreakerMutation.mutate({
              targetUserId: doodleTarget.userId,
              displayName: doodleTarget.displayName,
              doodlePayload,
            });
          }}
        />

        <MysterySketchModal
          open={mysteryModalOpen}
          onClose={() => setMysteryModalOpen(false)}
          radiusKm={debouncedRadius}
        />
      </div>
    );
  }

  // Cards Stack View
  return (
    <div className="flex flex-col gap-3">
      {/* Horizontal 24-hour Stories tray */}
      <StoryBar
        myName={myProfile?.displayName ?? currentUser?.fullName ?? "Me"}
        myAvatarUrl={myProfile?.avatarUrl}
        myGender={myProfile?.gender}
        isAuthenticated={isAuthenticated}
      />

      {/* Sticky full-screen-width search & filter chip header */}
      <div
        data-testid="sticky-discover-filter-header"
        className="sticky top-14 z-20 w-screen ml-[calc(50%-50vw)] border-b border-[var(--border)]/70 bg-[var(--background)]/95 px-3 py-2.5 backdrop-blur-md sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2.5">
          <div className="flex w-full items-center gap-2">
            <div className="relative flex flex-1 items-center">
              <Search className="pointer-events-none absolute left-4 h-4 w-4 text-[var(--muted-foreground)]" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, @username, city, or area..."
                className="h-10 rounded-full border-transparent bg-[var(--surface-muted)] pl-10 pr-12 shadow-none"
                aria-label="Search users, username, area or interests"
              />
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                aria-label="Open discovery filters"
                className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] transition hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>
          </div>
          {filterChipRow}
        </div>
      </div>

      {isAuthenticated ? (
        !canLoadDiscoveryData ? (
          <EmptyState
            icon={MapPin}
            title="Location is off"
            description="Turn on location to discover people nearby, or switch the radius to All over to browse members everywhere."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  onClick={shareCurrentForegroundLocation}
                  disabled={isUpdating}
                >
                  <LocateFixed className="h-4 w-4" />
                  Enable Location
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setRadiusKm(0)}
                >
                  <Globe2 className="h-4 w-4" />
                  Explore All over
                </Button>
                <Link
                  href="/friends?tab=discover"
                  className={buttonVariants({ variant: "outline" })}
                >
                  Find People Anywhere
                </Link>
              </div>
            }
          />
        ) : nearbyCardsQuery.isLoading ? (
          <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-4 py-2 md:grid-cols-2">
            <Skeleton className="h-72 rounded-[26px]" />
            <Skeleton className="h-72 rounded-[26px]" />
          </div>
        ) : liveStackItems.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No nearby people match your filters"
            description="Try expanding to All over, another interest, or search all Doodle accounts."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {!isGlobalScope && (
                  <Button type="button" onClick={() => setRadiusKm(0)}>
                    <Globe2 className="h-4 w-4" />
                    Browse All over
                  </Button>
                )}
                <Link
                  href="/friends?tab=discover"
                  className={buttonVariants({ variant: "outline" })}
                >
                  Find People &amp; Demo Accounts
                </Link>
              </div>
            }
          />
        ) : (
          <CompatibilityCardsView
            profiles={nearbyCardsQuery.data?.items ?? []}
            currentUserProfile={
              myProfile
                ? {
                    interests: myProfile.interests?.map(i => i.name) ?? [],
                    bio: myProfile.bio,
                    availabilityStatus: myProfile.availabilityStatus,
                    profession: myProfile.profession,
                  }
                : undefined
            }
            friendIds={friendIds}
            sentTargetIds={sentTargetIds}
            receivedRequestByUserId={receivedRequestByUserId}
            connectPendingUserId={
              connectMutation.isPending ? connectMutation.variables?.userId : null
            }
            messagePendingUserId={
              messageUserMutation.isPending
                ? messageUserMutation.variables?.userId
                : null
            }
            onConnect={(person) => connectMutation.mutate(person)}
            onMessage={(person) => messageUserMutation.mutate(person)}
            onSendDoodle={(person) =>
              setDoodleTarget({
                userId: person.userId,
                displayName: person.displayName,
              })
            }
            onReact={(person, reaction) =>
              reactionMutation.mutate({
                targetUserId: person.userId,
                displayName: person.displayName,
                reaction,
              })
            }
            isLoading={nearbyCardsQuery.isLoading}
          />
        )
      ) : previewStackItems.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No preview profiles match your filters"
          description="Try widening the distance to All over or clearing your search filter."
          action={
            <Button type="button" onClick={() => setRadiusKm(0)}>
              <Globe2 className="h-4 w-4" />
              Browse All over
            </Button>
          }
        />
      ) : (
        <CompatibilityCardsView
          profiles={MOCK_NEARBY_PEOPLE.filter((p) => {
            const radius = debouncedRadius;
            const interest = discoverySelectedInterest;
            const q = debouncedQuery.trim().toLowerCase();
            
            if (radius > 0 && p.distanceKm > radius) return false;
            if (
              interest !== "All" &&
              !p.interests.some((i) => i.toLowerCase() === interest.toLowerCase())
            ) {
              return false;
            }
            if (!q) return true;
            return (
              p.displayName.toLowerCase().includes(q) ||
              (p.city?.toLowerCase().includes(q) ?? false) ||
              p.interests.some((i) => i.toLowerCase().includes(q))
            );
          }).map((p) => ({
            userId: p.id,
            displayName: p.displayName,
            age: p.age,
            gender: p.gender,
            distanceLabel: p.distanceLabel,
            approximateDistanceMeters: p.distanceKm * 1000,
            bio: p.bio,
            avatarUrl: null,
            areaLabel: p.areaLabel,
            city: p.city,
            interests: p.interests,
            sharedInterests: p.interests.slice(0, 2),
            availabilityStatus: p.availabilityStatus,
            isFriend: false,
            profession: p.profession,
            education: p.education,
            languages: p.languages ?? [],
            viewerReaction: null,
          }))}
          currentUserProfile={{
            interests: ["Technology", "Coffee", "Music"],
            bio: "Looking to meet new people and explore the city.",
            availabilityStatus: "Free on weekends",
            profession: "Software Developer",
          }}
          onConnect={(person) => handlePreviewConnect(person)}
          onMessage={(person) => handlePreviewConnect(person)}
          isLoading={false}
        />
      )}

      <DiscoveryFilterModal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        radiusKm={radiusKm}
        setRadiusKm={setRadiusKm}
        selectedInterest={selectedInterest}
        setSelectedInterest={setSelectedInterest}
        interestOptions={allInterestOptions}
        discoveryView={discoveryView}
        setDiscoveryView={setDiscoveryView}
      />

      <DoodleCanvasModal
        open={Boolean(doodleTarget)}
        recipientName={doodleTarget?.displayName}
        sending={sendDoodleIcebreakerMutation.isPending}
        onClose={() => setDoodleTarget(null)}
        onSend={(doodlePayload) => {
          if (!doodleTarget) return;
          sendDoodleIcebreakerMutation.mutate({
            targetUserId: doodleTarget.userId,
            displayName: doodleTarget.displayName,
            doodlePayload,
          });
        }}
      />

      <MysterySketchModal
        open={mysteryModalOpen}
        onClose={() => setMysteryModalOpen(false)}
        radiusKm={debouncedRadius}
      />
    </div>
  );
}

function DiscoveryFilterModal({
  open,
  onClose,
  radiusKm,
  setRadiusKm,
  selectedInterest,
  setSelectedInterest,
  interestOptions,
  discoveryView,
  setDiscoveryView,
}: {
  open: boolean;
  onClose: () => void;
  radiusKm: number;
  setRadiusKm: (v: number) => void;
  selectedInterest: string;
  setSelectedInterest: (v: string) => void;
  interestOptions: string[];
  discoveryView: "map" | "cards";
  setDiscoveryView: (v: "map" | "cards") => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Filters">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium">View</span>
          <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setDiscoveryView("map")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition",
                discoveryView === "map"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)]"
              )}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setDiscoveryView("cards")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition",
                discoveryView === "cards"
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "text-[var(--muted-foreground)]"
              )}
            >
              Cards
            </button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
            <span>Distance scope</span>
            <span className="text-[var(--foreground)] font-semibold">{formatRadiusLabel(radiusKm)}</span>
          </div>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRadiusKm(opt.value)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition",
                  radiusKm === opt.value
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[var(--border)]"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {radiusKm > 0 && (
            <input
              type="range"
              min={1}
              max={50}
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          )}
        </div>

        <div>
          <p className="mb-2 text-xs font-medium">Interest</p>
          <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
            {interestOptions.map((interest) => (
              <button
                key={interest}
                type="button"
                onClick={() => setSelectedInterest(interest)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition",
                  selectedInterest === interest
                    ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                    : "bg-[var(--surface-muted)] text-[var(--foreground)] hover:bg-[var(--border)]"
                )}
              >
                {interest}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setRadiusKm(5);
              setSelectedInterest("All");
            }}
          >
            Reset
          </Button>
          <Button type="button" size="sm" onClick={onClose}>
            <UserPlus className="h-3.5 w-3.5" />
            Apply
          </Button>
        </div>
      </div>
    </Modal>
  );
}

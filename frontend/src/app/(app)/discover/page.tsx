"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  Globe2,
  LayoutGrid,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  Search,
  SlidersHorizontal,
  UserPlus,
  X,
} from "lucide-react";

const NearbyMap = dynamic(
  () => import("@/components/discovery/nearby-map").then((mod) => mod.NearbyMap),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 flex items-center justify-center bg-[#fbf8f3] dark:bg-[#09090b]">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
      </div>
    ),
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
import { startOrGetConversation } from "@/services/chat";
import {
  fetchNearbyCards,
  fetchNearbyMap,
  reactToProfile,
  type NearbyMapMarkerDto,
  type NearbySearchResponse,
  type ProfileReactionType,
} from "@/services/discovery";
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
  const [selectedMarker, setSelectedMarker] = useState<NearbyMapMarkerDto | null>(null);
  const [cardDismissed, setCardDismissed] = useState(false);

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

  const fallbackCenter = useMemo(
    () => resolveCityApproxCoords(myProfile?.city ?? currentUser?.city),
    [myProfile?.city, currentUser?.city]
  );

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

  if (discoveryView === "map") {
    return (
      <div className="absolute inset-0 h-full w-full overflow-hidden">
        <NearbyMap
          centerLatitude={mapCenterLat}
          centerLongitude={mapCenterLng}
          radiusKm={radiusKm}
          markers={activeMarkers}
          selectedMarkerId={displayedMarker?.userId ?? null}
          onSelectMarker={(marker) => {
            setCardDismissed(false);
            setSelectedMarker(marker);
          }}
          onLocateMe={
            isAuthenticated ? shareCurrentForegroundLocation : undefined
          }
          isLocating={isUpdating}
          fullScreen
        />

        {/* Top Floating HUD */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2 sm:inset-x-5 sm:top-5">
          {/* Row 1: Hamburger + Search on Left, Approximate Location + Avatar on Right */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 sm:max-w-md">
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
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search city, area, or interests..."
                  aria-label="Search area or interests"
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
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
            </div>

            {/* Right: Approximate Location Pill + Avatar */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/92 py-1 pl-3 pr-1 shadow-lg shadow-violet-950/10 backdrop-blur-md">
              <button
                type="button"
                onClick={handleToggleLocation}
                disabled={isUpdating}
                className="flex items-center gap-2 text-xs font-medium text-[var(--foreground)]"
              >
                {isUpdating ? (
                  <Loader2 className="h-3 w-3 animate-spin text-[var(--primary)]" />
                ) : (
                  <span
                    className={cn(
                      "h-2.5 w-2.5 rounded-full",
                      canQueryLiveDiscovery || !isAuthenticated
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    )}
                  />
                )}
                <span className="hidden md:inline">
                  Approximate Location:{" "}
                  {canQueryLiveDiscovery || !isAuthenticated ? "On" : "Off"}
                </span>
                <span className="md:hidden">
                  {canQueryLiveDiscovery || !isAuthenticated ? "On" : "Off"}
                </span>
              </button>

              <Link
                href={isAuthenticated ? "/profile" : "/login"}
                aria-label="Profile"
                className="shrink-0"
              >
                <Avatar
                  src={myProfile?.avatarUrl}
                  name={currentUser?.fullName ?? "Me"}
                  gender={myProfile?.gender}
                  initials={currentUser ? undefined : "ME"}
                  className="h-8 w-8 text-[11px]"
                />
              </Link>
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

        {/* Authenticated but Location Off Prompt Pill (hidden in All over mode) */}
        {isAuthenticated && !canQueryLiveDiscovery && !isGlobalScope && (
          <div className="pointer-events-auto absolute bottom-20 left-3 right-16 z-20 sm:bottom-6 sm:left-6 sm:right-auto sm:w-80">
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
        {displayedMarker && (!isAuthenticated || canLoadDiscoveryData) && (
          <div className="pointer-events-auto absolute bottom-20 left-3 right-16 z-20 sm:bottom-6 sm:left-6 sm:right-auto sm:w-80">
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
                placeholder="Search city, area, or interests..."
                className="h-10 rounded-full border-transparent bg-[var(--surface-muted)] pl-10 pr-12 shadow-none"
                aria-label="Search area or interests"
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

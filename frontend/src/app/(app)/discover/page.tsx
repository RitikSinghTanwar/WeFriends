"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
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
import {
  ProfileCard,
  type ProfileCardPerson,
} from "@/components/discovery/profile-card";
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
  fetchNearbyCards,
  fetchNearbyMap,
  type NearbyMapMarkerDto,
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

const RADIUS_STEPS = [1, 5, 10, 25, 50] as const;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

export default function DiscoverPage() {
  const queryClient = useQueryClient();
  const discoveryView = useUiStore((state) => state.discoveryView);
  const setDiscoveryView = useUiStore((state) => state.setDiscoveryView);
  const setDrawerOpen = useUiStore((state) => state.setNavDrawerOpen);
  const pushToast = useUiStore((state) => state.pushToast);

  const { data: currentUser } = useCurrentUser();
  const isAuthenticated = Boolean(currentUser);

  const [query, setQuery] = useState("");
  const [selectedInterest, setSelectedInterest] = useState("All");
  const [radiusKm, setRadiusKm] = useState<number>(5);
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

  const canQueryLiveDiscovery =
    isAuthenticated &&
    Boolean(locationPrefs?.sharingEnabled) &&
    Boolean(locationPrefs?.hasActiveLocation);

  const nearbyCardsQuery = useQuery({
    queryKey: ["nearby-cards", debouncedRadius, selectedInterest, debouncedQuery],
    queryFn: () =>
      fetchNearbyCards({
        radiusKm: debouncedRadius,
        interest: selectedInterest,
        query: debouncedQuery,
        size: 30,
      }),
    enabled: canQueryLiveDiscovery && discoveryView === "cards",
    retry: false,
  });

  const nearbyMapQuery = useQuery({
    queryKey: ["nearby-map", debouncedRadius, selectedInterest, debouncedQuery],
    queryFn: () =>
      fetchNearbyMap({
        radiusKm: debouncedRadius,
        interest: selectedInterest,
        query: debouncedQuery,
        size: 50,
      }),
    enabled: canQueryLiveDiscovery && discoveryView === "map",
    retry: false,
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
    return MOCK_NEARBY_PEOPLE.filter((p) => {
      if (p.distanceKm > debouncedRadius) return false;
      if (
        selectedInterest !== "All" &&
        !p.interests.some((i) => i.toLowerCase() === selectedInterest.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    }).map((p, idx) => ({
      userId: p.id,
      displayName: p.displayName,
      age: p.age,
      approximateLatitude: fallbackCenter.latitude + (idx - 2.3) * 0.0055,
      approximateLongitude: fallbackCenter.longitude + ((idx % 3) - 1) * 0.0075,
      distanceLabel: p.distanceLabel,
      avatarUrl: null,
      sharedInterests: p.interests.slice(0, 2),
    }));
  }, [debouncedQuery, debouncedRadius, selectedInterest, fallbackCenter]);

  const previewCards: ProfileCardPerson[] = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return MOCK_NEARBY_PEOPLE.filter((p) => {
      if (p.distanceKm > debouncedRadius) return false;
      if (
        selectedInterest !== "All" &&
        !p.interests.some((i) => i.toLowerCase() === selectedInterest.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.interests.some((i) => i.toLowerCase().includes(q))
      );
    }).map((p) => ({
      userId: p.id,
      displayName: p.displayName,
      age: p.age,
      distanceLabel: p.distanceLabel,
      bio: p.bio,
      interests: p.interests,
      avatarColor: p.avatarColor,
    }));
  }, [debouncedQuery, debouncedRadius, selectedInterest]);

  const activeMarkers = useMemo(() => {
    if (canQueryLiveDiscovery) return nearbyMapQuery.data?.markers ?? [];
    if (isAuthenticated) return [];
    return previewMarkers;
  }, [canQueryLiveDiscovery, isAuthenticated, nearbyMapQuery.data?.markers, previewMarkers]);

  const mapCenterLat = canQueryLiveDiscovery
    ? nearbyMapQuery.data?.centerLatitude ?? fallbackCenter.latitude
    : fallbackCenter.latitude;
  const mapCenterLng = canQueryLiveDiscovery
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
    <div className="relative flex items-center gap-1.5">
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setRadiusMenuOpen((v) => !v)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-muted)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] shadow-sm backdrop-blur-md transition active:scale-95 hover:bg-[var(--surface)]"
        >
          {radiusKm} km
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
        {radiusMenuOpen && (
          <div className="absolute left-0 top-9 z-30 flex flex-col gap-0.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-1.5 shadow-xl shadow-violet-950/15 backdrop-blur-md">
            {RADIUS_STEPS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => {
                  setRadiusKm(km);
                  setRadiusMenuOpen(false);
                }}
                className={cn(
                  "rounded-xl px-3 py-1 text-left text-xs font-medium whitespace-nowrap transition",
                  radiusKm === km
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                )}
              >
                {km} km
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {quickChips.map((chip) => {
          const active = selectedInterest.toLowerCase() === chip.toLowerCase();
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setSelectedInterest(active ? "All" : chip)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur-md transition active:scale-95",
                active
                  ? "border-emerald-200 bg-[#dcfce7]/95 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-200"
                  : "border-[var(--border)] bg-[var(--surface-muted)]/90 text-[var(--foreground)] hover:bg-[var(--surface)]"
              )}
            >
              {chipDisplayName(chip)}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDiscoveryView(discoveryView === "map" ? "cards" : "map")}
          aria-label={discoveryView === "map" ? "Cards" : "Map"}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/92 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] shadow-sm backdrop-blur-md transition active:scale-95 hover:bg-[var(--surface)]"
        >
          {discoveryView === "map" ? (
            <>
              <LayoutGrid className="h-3.5 w-3.5 text-[var(--primary)]" />
              Cards
            </>
          ) : (
            <>
              <MapIcon className="h-3.5 w-3.5 text-[var(--primary)]" />
              Map
            </>
          )}
        </button>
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
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2 sm:inset-x-5 sm:top-5">
          {/* Left: Hamburger + Search + Filter Chips */}
          <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-md">
            <div className="pointer-events-auto flex items-center gap-2">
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
                  placeholder="Search area or interests..."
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

            <div className="pointer-events-auto">{filterChipRow}</div>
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
                initials={currentUser ? undefined : "ME"}
                className="h-8 w-8 text-[11px]"
              />
            </Link>
          </div>
        </div>

        {/* Geo Error Notice (only when an error exists) */}
        {geoError && (
          <div className="pointer-events-auto absolute left-3 top-28 z-20 rounded-full border border-rose-200 dark:border-rose-900 bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 shadow-md sm:left-5">
            {geoError}
          </div>
        )}

        {/* Authenticated but Location Off Prompt Pill */}
        {isAuthenticated && !canQueryLiveDiscovery && (
          <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-6 sm:left-6 sm:right-auto sm:w-80">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 p-3.5 shadow-xl shadow-violet-950/15 backdrop-blur-md">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                  Location is off
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Turn on to see people nearby
                </p>
              </div>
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
        )}

        {/* Bottom-Left Selected User Card matching reference UI */}
        {displayedMarker && (!isAuthenticated || canQueryLiveDiscovery) && (
          <div className="pointer-events-auto absolute bottom-24 left-3 right-16 z-20 sm:bottom-6 sm:left-6 sm:right-auto sm:w-80">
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

  // Cards View
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search area or interests..."
              className="rounded-full bg-[var(--surface)] pl-10 pr-12 shadow-xs"
              aria-label="Search area or interests"
            />
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              aria-label="Open discovery filters"
              className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-full text-[var(--muted-foreground)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--primary)]"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
        {filterChipRow}
      </div>

      {isAuthenticated ? (
        !canQueryLiveDiscovery ? (
          <EmptyState
            icon={MapPin}
            title="Location is off"
            description="Turn on location to discover people nearby, or browse everyone on Doodle."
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
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
            <Skeleton className="h-36" />
          </div>
        ) : (nearbyCardsQuery.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No nearby people match your filters"
            description="Try a wider radius, another interest, or search all Doodle accounts regardless of distance."
            action={
              <Link
                href="/friends?tab=discover"
                className={buttonVariants({ variant: "primary" })}
              >
                Find People & Demo Accounts
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {nearbyCardsQuery.data?.items.map((person) => {
              const hasIncoming = receivedRequestByUserId.has(person.userId);
              const hasSent = sentTargetIds.has(person.userId);
              const connectLabel = person.isFriend
                ? "Friends"
                : hasIncoming
                  ? "Accept"
                  : hasSent
                    ? "Requested"
                    : "Connect";
              const connectDisabled =
                person.isFriend || hasSent || connectMutation.isPending;

              return (
                <ProfileCard
                  key={person.userId}
                  person={person}
                  canLinkProfile
                  connectLabel={connectLabel}
                  connectDisabled={connectDisabled}
                  onConnect={(target) => connectMutation.mutate(target)}
                />
              );
            })}
          </div>
        )
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {previewCards.map((person) => (
            <ProfileCard
              key={person.userId}
              person={person}
              onConnect={handlePreviewConnect}
            />
          ))}
        </div>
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
                  ? "bg-[var(--primary)] text-white"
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
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--muted-foreground)]"
              )}
            >
              Cards
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-medium">
            <span>Radius</span>
            <span className="text-[var(--primary)]">{radiusKm} km</span>
          </label>
          <input
            type="range"
            min={1}
            max={50}
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="w-full accent-[var(--primary)]"
          />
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
                    ? "bg-[var(--primary)] text-white"
                    : "bg-[var(--surface-muted)] text-[var(--primary)] hover:bg-violet-200/70 dark:hover:bg-[var(--border)]"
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

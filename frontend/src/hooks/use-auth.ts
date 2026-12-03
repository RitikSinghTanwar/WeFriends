"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { fetchCurrentUser, logoutAccount } from "@/services/auth";
import { useUiStore } from "@/store/ui-store";

export const CURRENT_USER_QUERY_KEY = ["current-user"] as const;

export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 60_000,
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pushToast = useUiStore((state) => state.pushToast);

  return useMutation({
    mutationFn: logoutAccount,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: CURRENT_USER_QUERY_KEY });
      pushToast({
        title: "Signed out",
        description: "Your session cookies have been cleared.",
      });
      router.push("/login");
    },
    onError: () => {
      queryClient.removeQueries({ queryKey: CURRENT_USER_QUERY_KEY });
      router.push("/login");
    },
  });
}


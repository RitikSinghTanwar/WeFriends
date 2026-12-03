"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api-client";
import { submitReport, type ReportTargetType } from "@/services/safety";
import { useUiStore } from "@/store/ui-store";

const REASONS = [
  { value: "HARASSMENT", label: "Harassment or bullying" },
  { value: "SPAM", label: "Spam or scam" },
  { value: "INAPPROPRIATE_CONTENT", label: "Inappropriate content" },
  { value: "FAKE_PROFILE", label: "Fake or impersonation profile" },
  { value: "SAFETY_CONCERN", label: "Safety concern" },
];

export function ReportModal({
  open,
  onClose,
  targetType,
  targetId,
  title = "Submit Report",
}: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  title?: string;
}) {
  const pushToast = useUiStore((state) => state.pushToast);
  const [reason, setReason] = useState("HARASSMENT");
  const [details, setDetails] = useState("");

  const reportMutation = useMutation({
    mutationFn: () =>
      submitReport({
        targetType,
        targetId,
        reason,
        details: details.trim() || undefined,
      }),
    onSuccess: () => {
      setDetails("");
      onClose();
      pushToast({
        title: "Report submitted",
        description: "Our moderation team will review your report.",
        variant: "default",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Could not submit report",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "warning",
      });
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description="Reports are reviewed confidentially by our safety team."
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium">Reason</label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--foreground)]"
          >
            {REASONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium">
            Additional Details (optional)
          </label>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Share context to help reviewers..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={reportMutation.isPending}
            onClick={() => reportMutation.mutate()}
          >
            {reportMutation.isPending ? "Submitting..." : "Submit Report"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

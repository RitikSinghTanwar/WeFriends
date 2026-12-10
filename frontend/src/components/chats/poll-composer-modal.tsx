"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BarChart3, Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/api-client";
import { createChatPoll, type MessageViewDto } from "@/services/chat";
import { useUiStore } from "@/store/ui-store";

export function PollComposerModal({
  open,
  conversationId,
  onClose,
  onCreated,
}: {
  open: boolean;
  conversationId: string;
  onClose: () => void;
  onCreated: (message: MessageViewDto) => void;
}) {
  const pushToast = useUiStore((state) => state.pushToast);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);

  const resetAndClose = () => {
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(false);
    onClose();
  };

  const trimmedOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSubmit =
    question.trim().length > 0 && trimmedOptions.length >= 2 && trimmedOptions.length <= 8;

  const createPollMutation = useMutation({
    mutationFn: () =>
      createChatPoll(conversationId, {
        question: question.trim(),
        options: trimmedOptions,
        allowMultiple,
      }),
    onSuccess: (created) => {
      onCreated(created);
      resetAndClose();
    },
    onError: (err) => {
      pushToast({
        title: "Could not create poll",
        description: err instanceof ApiError ? err.message : "Please check your question and options.",
        variant: "warning",
      });
    },
  });

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Create a Poll"
      description="Ask a question and let people vote directly in chat."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit || createPollMutation.isPending) return;
          createPollMutation.mutate();
        }}
        className="space-y-4"
      >
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--foreground)]">
            Poll Question
          </label>
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Where should we meet on Saturday?"
            maxLength={240}
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--foreground)]">
              Options ({trimmedOptions.length}/8)
            </label>
            {options.length < 8 && (
              <button
                type="button"
                onClick={() => setOptions((prev) => [...prev, ""])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Add option
              </button>
            )}
          </div>

          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <Input
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) =>
                      prev.map((item, i) => (i === idx ? e.target.value : item))
                    )
                  }
                  placeholder={`Option ${idx + 1}`}
                  maxLength={120}
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove option ${idx + 1}`}
                    onClick={() =>
                      setOptions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--muted-foreground)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40 px-3.5 py-2.5 text-xs">
          <span className="font-medium text-[var(--foreground)]">
            Allow multiple answers
          </span>
          <input
            type="checkbox"
            checked={allowMultiple}
            onChange={(e) => setAllowMultiple(e.target.checked)}
            className="h-4 w-4 accent-[var(--primary)]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={resetAndClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!canSubmit || createPollMutation.isPending}
          >
            {createPollMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BarChart3 className="h-3.5 w-3.5" />
            )}
            Send Poll
          </Button>
        </div>
      </form>
    </Modal>
  );
}

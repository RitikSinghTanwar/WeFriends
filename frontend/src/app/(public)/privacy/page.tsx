import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Card>
          <CardHeader>
            <Badge variant="warning" className="w-fit">
              Draft Template · Pending Legal Review (India DPDPA 2023 / Rules 2025)
            </Badge>
            <CardTitle className="mt-2 text-2xl">Privacy Policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-[var(--muted-foreground)]">
            <p>
              Near Me Friends (We Friends) is designed around data minimization,
              explicit consent, and strict location privacy for verified adults
              aged 18 and above.
            </p>
            <p>
              <strong>Foreground Location Only:</strong> In the Progressive Web
              Application, your location is accessed only with explicit browser
              permission while the app is active. Exact GPS coordinates are never
              returned to other users.
            </p>
            <p>
              <strong>Retention & Erasure:</strong> Active location records
              expire automatically, and users may pause sharing, deactivate, or
              request account deletion at any time.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}


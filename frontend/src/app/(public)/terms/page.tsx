import { PublicHeader } from "@/components/layout/public-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Card>
          <CardHeader>
            <Badge variant="warning" className="w-fit">
              Draft Template · Pending Legal Review
            </Badge>
            <CardTitle className="mt-2 text-2xl">Terms of Service</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-[var(--muted-foreground)]">
            <p>
              Access to Near Me Friends during the initial MVP release is
              strictly limited to individuals aged 18 years or older.
            </p>
            <p>
              Harassment, impersonation, automated scraping/triangulation of user
              locations, and unauthorized data collection are strictly prohibited
              and subject to suspension or permanent ban.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}


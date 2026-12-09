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
              Use of Doodle is subject to our community safety guidelines and
              privacy standards.
            </p>
            <p>
              Harassment, impersonation, automated scraping/triangulation of user
              locations, and unauthorized data collection are strictly prohibited
              and subject to suspension or permanent ban.
            </p>
            <p className="border-t border-[var(--border)] pt-3 text-xs">
              Default illustrated avatars are generated using DiceBear (remix of{" "}
              <span className="font-medium text-[var(--foreground)]">ToonHead</span> by
              Johan Melin), licensed under{" "}
              <a
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--primary)] hover:underline"
              >
                CC BY 4.0
              </a>
              .
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}


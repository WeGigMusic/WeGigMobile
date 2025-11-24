import { useQuery } from "@tanstack/react-query";
import { Music2, AlertCircle, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { GigCard } from "@/components/gig-card";
import { AddGigForm } from "@/components/add-gig-form";
import { queryClient } from "@/lib/queryClient";
import type { Gig } from "@shared/schema";

export default function Home() {
  const { data: gigs, isLoading, isError, error } = useQuery<Gig[]>({
    queryKey: ["/api/gigs"],
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Music2 className="h-8 w-8 text-primary" data-testid="icon-logo" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold font-display" data-testid="text-app-title">
                WeGigUI
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground" data-testid="text-app-subtitle">
                My Concert Diary
              </p>
            </div>
          </div>
          {gigs && (
            <Badge variant="secondary" className="text-sm" data-testid="badge-gig-count">
              {gigs.length} {gigs.length === 1 ? "Gig" : "Gigs"}
            </Badge>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid lg:grid-cols-[1.5fr_1fr] gap-8">
          <section>
            <h2 className="text-2xl font-semibold font-display mb-6" data-testid="heading-gig-history">
              Gig History
            </h2>
            
            {isLoading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <Card key={i}>
                    <CardHeader>
                      <Skeleton className="h-6 w-3/4" />
                      <Skeleton className="h-4 w-1/2" />
                    </CardHeader>
                    <CardContent>
                      <Skeleton className="h-4 w-full" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : isError ? (
              <Alert variant="destructive" data-testid="alert-error">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Failed to load gig history</AlertTitle>
                <AlertDescription className="space-y-3">
                  <p>
                    {error instanceof Error 
                      ? error.message 
                      : "Unable to connect to the gig API. Please try again later."}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/gigs"] })}
                    className="mt-2"
                    data-testid="button-retry"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Retry
                  </Button>
                </AlertDescription>
              </Alert>
            ) : !gigs || gigs.length === 0 ? (
              <Card className="p-12">
                <div className="text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="rounded-full bg-primary/10 p-6">
                      <Music2 className="h-12 w-12 text-primary" />
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold mb-2" data-testid="text-empty-state-title">
                      No gigs yet
                    </h3>
                    <p className="text-muted-foreground" data-testid="text-empty-state-message">
                      Add your first concert to start building your gig diary!
                    </p>
                  </div>
                </div>
              </Card>
            ) : (
              <div className="space-y-4" data-testid="list-gigs">
                {gigs.map((gig) => (
                  <GigCard key={gig.id} gig={gig} />
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="text-2xl font-semibold font-display mb-6" data-testid="heading-add-gig">
              Log New Gig
            </h2>
            <AddGigForm />
          </section>
        </div>
      </main>
    </div>
  );
}

import { Calendar, MapPin, Music2, Star } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { Gig } from "@shared/schema";
import { format } from "date-fns";

interface GigCardProps {
  gig: Gig;
}

export function GigCard({ gig }: GigCardProps) {
  const formattedDate = gig.date 
    ? format(new Date(gig.date), "MMMM d, yyyy")
    : gig.date;

  return (
    <Card 
      className="hover-elevate transition-all duration-200"
      data-testid={`card-gig-${gig.id}`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <h3 className="text-xl font-bold mb-1 truncate" data-testid={`text-artist-${gig.id}`}>
              {gig.artist}
            </h3>
            <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap">
              <div className="flex items-center gap-1.5" data-testid={`text-venue-${gig.id}`}>
                <Music2 className="h-3.5 w-3.5" />
                <span>{gig.venue}</span>
              </div>
              <span className="text-border">•</span>
              <div className="flex items-center gap-1.5" data-testid={`text-city-${gig.id}`}>
                <MapPin className="h-3.5 w-3.5" />
                <span>{gig.city}</span>
              </div>
            </div>
          </div>
          
          {gig.rating && (
            <div className="flex items-center gap-1" data-testid={`rating-${gig.id}`}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-4 w-4 ${
                    star <= gig.rating!
                      ? "fill-primary text-primary"
                      : "text-muted"
                  }`}
                  data-testid={`star-${star}-${gig.id}`}
                />
              ))}
            </div>
          )}
        </div>
      </CardHeader>
      
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2 text-sm" data-testid={`text-date-${gig.id}`}>
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <span className="text-foreground">{formattedDate}</span>
        </div>
        
        {gig.notes && (
          <p className="text-sm text-muted-foreground leading-relaxed" data-testid={`text-notes-${gig.id}`}>
            {gig.notes}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

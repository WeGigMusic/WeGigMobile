import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { insertGigSchema, type InsertGig } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useState } from "react";

export function AddGigForm() {
  const { toast } = useToast();
  const [selectedRating, setSelectedRating] = useState<number | undefined>();

  const form = useForm<InsertGig>({
    resolver: zodResolver(insertGigSchema),
    defaultValues: {
      artist: "",
      venue: "",
      city: "",
      date: "",
      rating: undefined,
      notes: "",
    },
  });

  const addGigMutation = useMutation({
    mutationFn: async (data: InsertGig) => {
      return apiRequest("POST", "/api/gigs", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/gigs"] });
      form.reset({
        artist: "",
        venue: "",
        city: "",
        date: "",
        rating: undefined,
        notes: "",
      });
      setSelectedRating(undefined);
      toast({
        title: "Gig added!",
        description: "Your concert has been logged successfully.",
      });
    },
    onError: (error: any) => {
      const message = error.message || "Failed to add gig. Please try again.";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: InsertGig) => {
    addGigMutation.mutate(data);
  };

  return (
    <Card className="sticky top-24">
      <CardHeader>
        <CardTitle className="font-display">Add Concert</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="artist"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Artist *</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Arctic Monkeys" 
                      {...field}
                      data-testid="input-artist"
                    />
                  </FormControl>
                  <FormMessage data-testid="error-artist" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="venue"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Venue *</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., Madison Square Garden" 
                      {...field}
                      data-testid="input-venue"
                    />
                  </FormControl>
                  <FormMessage data-testid="error-venue" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>City *</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g., New York" 
                      {...field}
                      data-testid="input-city"
                    />
                  </FormControl>
                  <FormMessage data-testid="error-city" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date *</FormLabel>
                  <FormControl>
                    <Input 
                      type="date" 
                      {...field}
                      data-testid="input-date"
                    />
                  </FormControl>
                  <FormMessage data-testid="error-date" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="rating"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Rating (Optional)</FormLabel>
                  <FormControl>
                    <div className="flex gap-1" data-testid="rating-input">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => {
                            const newRating = star === selectedRating ? undefined : star;
                            setSelectedRating(newRating);
                            field.onChange(newRating);
                          }}
                          className="transition-all hover:scale-110"
                          data-testid={`button-star-${star}`}
                        >
                          <Star
                            className={`h-8 w-8 ${
                              selectedRating && star <= selectedRating
                                ? "fill-primary text-primary"
                                : "text-muted hover:text-primary/50"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </FormControl>
                  <FormMessage data-testid="error-rating" />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Any memorable moments, setlist highlights, or thoughts..."
                      className="resize-none min-h-[100px]"
                      {...field}
                      data-testid="input-notes"
                    />
                  </FormControl>
                  <FormMessage data-testid="error-notes" />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="w-full"
              disabled={addGigMutation.isPending}
              data-testid="button-submit"
            >
              {addGigMutation.isPending ? "Adding..." : "Add Gig"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

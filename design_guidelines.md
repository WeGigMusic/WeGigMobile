# WeGigUI Design Guidelines

## Design Approach
**System**: Material Design with music-app influences (Spotify, Apple Music)
**Rationale**: Personal diary tool requiring clean data display, intuitive form input, and music-themed personality

## Core Design Principles
- **Data-First**: Gig list is the hero, not decorative imagery
- **Efficient Input**: Form should feel quick and frictionless
- **Personal Touch**: Warm, music-focused atmosphere without sacrificing utility
- **Scannable History**: Easy to browse past concerts at a glance

## Layout & Structure

**Overall Layout**:
- Single-page application with fixed header
- Two-column desktop layout (60/40 split): Left = Gig list, Right = Add gig form
- Mobile: Stacked layout with form at top, list below
- Maximum container width: `max-w-7xl`
- Use tailwind spacing units: **2, 4, 6, 8, 12, 16** for consistency

**Header** (sticky, full-width):
- App title "WeGigUI" with music note icon (Font Awesome)
- Subtitle: "My Concert Diary"
- Stats badge showing total gigs count

**Gig List Section**:
- Card-based layout with subtle shadows
- Each card displays: Artist name (bold, large), Venue + City (secondary), Date (formatted), Star rating (1-5 visual stars), Notes preview (truncated)
- Most recent gigs at top
- Empty state: "No gigs yet – add your first concert!"
- Smooth fade-in animation when new gig added

**Add Gig Form Section**:
- Contained in elevated card with subtle background differentiation
- Form title: "Log New Gig"
- Grouped inputs with clear labels
- Error messages appear inline below each field
- Success toast notification after submission

## Typography
**Fonts**: 
- Primary: Inter (Google Fonts) - clean, modern
- Accent: Poppins (Google Fonts) - for headers, adds personality

**Hierarchy**:
- H1 (App title): text-3xl, font-bold (Poppins)
- H2 (Section headers): text-2xl, font-semibold (Poppins)
- Artist names: text-xl, font-bold (Inter)
- Body text: text-base (Inter)
- Secondary info: text-sm, reduced opacity
- Form labels: text-sm, font-medium

## Component Library

**Icons**: Font Awesome (CDN)
- Music note, calendar, location pin, star (filled/empty), plus icon

**Cards**:
- Rounded corners: `rounded-lg`
- Padding: `p-6`
- Border: subtle, 1px
- Shadow: `shadow-md` on hover `shadow-lg`

**Form Inputs**:
- Full-width with consistent padding: `p-3`
- Rounded: `rounded-md`
- Border with focus ring on interaction
- Date input: Native HTML5 date picker
- Rating: 5-star button group (clickable stars)
- Notes: Textarea with `rows="3"`

**Buttons**:
- Primary CTA: "Add Gig" - Large, rounded, full-width on mobile
- Hover state: Slight scale transform (scale-105)

**Rating Display**:
- Visual stars (★ for filled, ☆ for empty) using Font Awesome icons
- Inline display next to gig details

**Error Handling**:
- Inline validation messages below inputs (small text)
- Toast notification for API errors (top-right corner, auto-dismiss)

## Spacing System
- Section gaps: `gap-8` (desktop), `gap-6` (mobile)
- Card margins: `mb-4`
- Form field spacing: `space-y-4`
- Padding: Use increments of 4 (p-4, p-6, p-8)

## Visual Enhancements
- Subtle gradient background (music-themed, very muted)
- Micro-interaction: Card hover lift effect
- Loading skeleton for gig list on initial fetch
- Smooth transitions on all interactive elements (transition-all duration-200)

## Responsive Behavior
- Desktop (lg+): Two-column layout
- Tablet (md): Stacked with form fixed at top
- Mobile: Full-width cards, larger touch targets (min-h-12 for buttons)

## Accessibility
- Semantic HTML (`<form>`, `<article>` for gig cards)
- ARIA labels for star rating inputs
- Focus indicators on all interactive elements
- Error messages associated with inputs via `aria-describedby`

This creates a polished, music-focused personal diary that feels intimate yet highly functional for logging and browsing concert history.
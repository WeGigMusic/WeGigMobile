# WeGigUI - Concert Diary Application

## Overview

WeGigUI is a personal concert diary application that allows users to log and browse concerts they've attended. The application follows a Material Design aesthetic with music-app influences (Spotify, Apple Music), emphasizing clean data display and efficient form input. It features a single-page interface with a gig list and an add-gig form, using a modern React frontend with an Express backend that proxies requests to an external API.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework & Libraries:**
- React with TypeScript for type safety
- Vite as the build tool and development server
- Wouter for lightweight client-side routing
- TanStack Query (React Query) for server state management and API caching
- React Hook Form with Zod for form validation and schema validation

**UI Component System:**
- Shadcn/ui components (New York style) built on Radix UI primitives
- Tailwind CSS for styling with custom design tokens
- CSS variables for theming (light mode by default)
- Custom fonts: Inter for body text, Poppins for headings

**Design Pattern:**
- Single-page application architecture
- Component-based structure with separation of concerns
- Responsive layout: two-column desktop (60/40 split), stacked mobile
- Data-first approach with gig list as the primary feature

### Backend Architecture

**Server Framework:**
- Express.js with TypeScript
- Separate development and production entry points
- Vite middleware integration for development hot-reloading

**API Architecture:**
- API proxy pattern: all `/api/*` routes forward to external API service
- External API base URL: `https://157e620b-d8fb-4a4a-a43f-a24b82c1bdc4-00-sokvlfjo4sjl.spock.replit.dev`
- RESTful endpoints for gig CRUD operations (currently GET and POST)
- JSON request/response format with error handling

**Development vs Production:**
- Development: Vite dev server with HMR, template reloading
- Production: Static file serving from `dist/public` directory
- Environment-based configuration through NODE_ENV

### Data Storage Solutions

**Database:**
- PostgreSQL configured through Drizzle ORM
- Database URL provided via environment variable (DATABASE_URL)
- Schema defined in `shared/schema.ts` with Zod validation
- Migrations stored in `./migrations` directory

**Data Model:**
- Gig entity with fields: id, artist, venue, city, date (YYYY-MM-DD), rating (1-5), notes
- Zod schemas for runtime validation (gigSchema, insertGigSchema)
- Type-safe TypeScript types derived from Zod schemas

**Note:** While Drizzle is configured for PostgreSQL, the current implementation proxies to an external API rather than using a local database. The database infrastructure is prepared but not actively used in the current routing layer.

### External Dependencies

**Core External Services:**
- External Gig API: Handles all data persistence operations at `https://157e620b-d8fb-4a4a-a43f-a24b82c1bdc4-00-sokvlfjo4sjl.spock.replit.dev`
- Google Fonts: Inter and Poppins fonts loaded from Google Fonts CDN

**Key Third-Party Libraries:**
- **UI/Styling:** Radix UI primitives, Tailwind CSS, class-variance-authority, clsx
- **Forms:** React Hook Form, @hookform/resolvers, Zod
- **Data Fetching:** TanStack Query (React Query)
- **Database ORM:** Drizzle ORM, @neondatabase/serverless (Neon Database adapter)
- **Utilities:** date-fns for date formatting, lucide-react for icons

**Development Tools:**
- Replit-specific plugins: vite-plugin-runtime-error-modal, vite-plugin-cartographer, vite-plugin-dev-banner
- TypeScript for type checking
- ESBuild for production server bundling

**Authentication:**
- Session storage infrastructure present (connect-pg-simple for PostgreSQL session store)
- User schema defined in storage layer but not actively implemented in current routes
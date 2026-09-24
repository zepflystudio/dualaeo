-- Reviews and partner logos for the home page, owned by Super Admin.
-- Nothing is shown until an admin adds a real one: no seeded testimonials.
CREATE TABLE "Testimonial" (
  "id" TEXT NOT NULL,
  "quote" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "authorRole" TEXT NOT NULL DEFAULT '',
  "company" TEXT NOT NULL DEFAULT '',
  "avatarUrl" TEXT,
  "rating" INTEGER,
  "sourceUrl" TEXT,
  "published" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Testimonial_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Partner" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "logoUrl" TEXT NOT NULL DEFAULT '',
  "url" TEXT NOT NULL DEFAULT '',
  "kind" TEXT NOT NULL DEFAULT 'partner',
  "published" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Testimonial_published_sortOrder_idx" ON "Testimonial"("published", "sortOrder");
CREATE INDEX "Partner_published_sortOrder_idx" ON "Partner"("published", "sortOrder");

-- Marketing to-do list, so growth work lives in the product rather than a doc.
CREATE TABLE "MarketingIdea" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "detail" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL DEFAULT 'general',
  "status" TEXT NOT NULL DEFAULT 'TODO',
  "impact" INTEGER NOT NULL DEFAULT 3,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MarketingIdea_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MarketingIdea_status_sortOrder_idx" ON "MarketingIdea"("status", "sortOrder");

-- CreateTable
CREATE TABLE "cook_notes" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipeId" TEXT,
    "dishKey" TEXT NOT NULL,
    "tags" TEXT[],
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cook_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cook_notes_userId_dishKey_idx" ON "cook_notes"("userId", "dishKey");

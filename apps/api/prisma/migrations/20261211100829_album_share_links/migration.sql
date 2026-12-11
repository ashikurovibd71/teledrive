-- CreateTable
CREATE TABLE "album_share_links" (
    "id" UUID NOT NULL,
    "album_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "album_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "album_share_links_token_key" ON "album_share_links"("token");

-- CreateIndex
CREATE INDEX "album_share_links_expires_at_idx" ON "album_share_links"("expires_at");

-- AddForeignKey
ALTER TABLE "album_share_links" ADD CONSTRAINT "album_share_links_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

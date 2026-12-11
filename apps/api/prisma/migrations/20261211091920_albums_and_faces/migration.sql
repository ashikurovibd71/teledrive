-- AlterTable
ALTER TABLE "backup_files" ADD COLUMN     "face_scanned" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "albums" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_auto_face" BOOLEAN NOT NULL DEFAULT false,
    "cover_file_id" UUID,
    "face_centroid" DOUBLE PRECISION[] DEFAULT ARRAY[]::DOUBLE PRECISION[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "albums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "album_files" (
    "id" UUID NOT NULL,
    "album_id" UUID NOT NULL,
    "backup_file_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "album_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "detected_faces" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "backup_file_id" UUID NOT NULL,
    "album_id" UUID,
    "descriptor" DOUBLE PRECISION[],
    "box_x" DOUBLE PRECISION NOT NULL,
    "box_y" DOUBLE PRECISION NOT NULL,
    "box_w" DOUBLE PRECISION NOT NULL,
    "box_h" DOUBLE PRECISION NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "detected_faces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "albums_user_id_is_auto_face_idx" ON "albums"("user_id", "is_auto_face");

-- CreateIndex
CREATE INDEX "album_files_backup_file_id_idx" ON "album_files"("backup_file_id");

-- CreateIndex
CREATE UNIQUE INDEX "album_files_album_id_backup_file_id_key" ON "album_files"("album_id", "backup_file_id");

-- CreateIndex
CREATE INDEX "detected_faces_user_id_album_id_idx" ON "detected_faces"("user_id", "album_id");

-- CreateIndex
CREATE INDEX "detected_faces_backup_file_id_idx" ON "detected_faces"("backup_file_id");

-- AddForeignKey
ALTER TABLE "albums" ADD CONSTRAINT "albums_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "album_files" ADD CONSTRAINT "album_files_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "album_files" ADD CONSTRAINT "album_files_backup_file_id_fkey" FOREIGN KEY ("backup_file_id") REFERENCES "backup_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detected_faces" ADD CONSTRAINT "detected_faces_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detected_faces" ADD CONSTRAINT "detected_faces_backup_file_id_fkey" FOREIGN KEY ("backup_file_id") REFERENCES "backup_files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detected_faces" ADD CONSTRAINT "detected_faces_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "albums"("id") ON DELETE SET NULL ON UPDATE CASCADE;

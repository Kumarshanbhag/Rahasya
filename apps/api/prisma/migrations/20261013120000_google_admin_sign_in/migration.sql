-- Admins sign in with Google: no admin passwords, invite tokens or security keys any more.

-- DropForeignKey
ALTER TABLE "admin_keys" DROP CONSTRAINT "admin_keys_admin_id_fkey";

-- DropIndex
DROP INDEX "admins_invite_hash_key";

-- AlterTable
ALTER TABLE "admins" DROP COLUMN "invite_hash",
DROP COLUMN "password_hash";

-- DropTable
DROP TABLE "admin_keys";
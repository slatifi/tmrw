-- AlterTable
ALTER TABLE "guideline" ADD COLUMN     "workflow" JSONB NOT NULL DEFAULT '{"nodes":[{"id":"1","type":"start","position":{"x":0,"y":0},"data":{}}],"edges":[]}';

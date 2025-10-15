#!/bin/sh

pnpx prisma migrate deploy
node dist/src/main.js

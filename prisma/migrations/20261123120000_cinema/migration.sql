CREATE TABLE "CinemaTicket" (
    "id" SERIAL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "movieId" TEXT,
    "funcionAt" TIMESTAMP(3) NOT NULL,
    "sala" INTEGER NOT NULL,
    "asiento" TEXT NOT NULL,
    "asientoActivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CinemaTicket_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CinemaTicket_sala_funcionAt_asientoActivo_key"
    ON "CinemaTicket"("sala", "funcionAt", "asientoActivo");
CREATE INDEX "CinemaTicket_movieId_idx" ON "CinemaTicket"("movieId");
CREATE INDEX "CinemaTicket_userId_idx" ON "CinemaTicket"("userId");

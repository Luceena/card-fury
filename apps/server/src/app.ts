import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineRoom, defineServer } from "colyseus";
import express from "express";
import { GameRoom } from "./rooms/GameRoom.ts";

const webDist = fileURLToPath(new URL("../../web/dist", import.meta.url));

const server = defineServer({
  rooms: { game: defineRoom(GameRoom) },
  express: (app) => {
    // Em desenvolvimento o Vite entrega o site; em produção, este servidor.
    if (process.env.NODE_ENV !== "production" || !existsSync(webDist)) return;
    app.use(express.static(webDist));
    app.get("/sala/:code", (_req, res) => res.sendFile("index.html", { root: webDist }));
  },
});

export default server;

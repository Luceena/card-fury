import server from "./app.ts";

const port = Number(process.env.PORT ?? 2567);
await server.listen(port);
console.log(`Card_fury no ar na porta ${port}`);

# Card_fury

Jogo de cartas multiplayer para 2 a 6 amigos, no navegador, com regras customizáveis por sala. Cinco cartas exclusivas são opcionais: Fúria, Espelho, Roubo, Duelo e Neblina. Quem controla a sala pode completar a mesa com bots.

## Rodar

Requer Node 22.18 ou mais novo (recomendado: 26 LTS).

```bash
npm install
npm run dev
```

Abra http://localhost:5173. Para testar no celular, na mesma rede Wi-Fi, use o endereço "Network" que o Vite mostra.

Em produção, um só servidor entrega o site e as salas:

```bash
npm run build
PORT=2567 npm start
```

## Publicar

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Luceena/card-fury)

O `render.yaml` descreve o serviço no plano grátis do Render. Depois da primeira publicação, cada mudança na `main` vai ao ar quando o CI passa.

- Após 15 minutos sem ninguém, o servidor dorme. O próximo acesso espera cerca de 1 minuto.
- As salas ficam só na memória: publicar uma versão nova, ou o Render reiniciar o servidor, encerra as partidas abertas.

## Testar

```bash
npm run typecheck
npm test                      # regras e servidor
npx playwright install chromium
npm run test:e2e              # dois navegadores na mesma sala
```

Com o Chrome já instalado, `PW_CHANNEL=chrome npm run test:e2e` dispensa o `playwright install`.

## Pastas

- `packages/rules`: regras do jogo. Não conhece tela, rede nem Colyseus.
- `apps/server`: salas do Colyseus. O Node roda o TypeScript direto, sem etapa de build, então só vale sintaxe apagável (sem `enum` e sem decoradores).
- `apps/web`: telas em React com Vite.
- `e2e`: testes com navegadores reais.

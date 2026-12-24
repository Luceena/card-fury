import { connect, createServer, type AddressInfo, type Socket } from "node:net";
import { expect, test, type Browser, type Page } from "@playwright/test";

const PHONE = { width: 375, height: 667 };
const COMPUTER = { width: 1280, height: 800 };

async function enter(browser: Browser, viewport: typeof PHONE, nickname: string, url = "/") {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.goto(url);
  await page.getByLabel("Seu apelido").fill(nickname);
  await page.getByRole("button", { name: url === "/" ? "Criar sala" : "Entrar na sala" }).click();
  await expect(page.getByTestId("code")).toHaveText(/^[A-Z]{6}$/);
  return page;
}

/** Um caminho até o servidor que dá para cortar, como uma queda de internet. */
async function openLink() {
  const sockets = new Set<Socket>();
  const proxy = createServer((near) => {
    const far = connect(2599, "localhost");
    near.pipe(far).pipe(near);
    for (const socket of [near, far]) {
      sockets.add(socket);
      socket.on("error", () => {});
      socket.on("close", () => sockets.delete(socket));
    }
  });
  await new Promise<void>((resolve) => proxy.listen(0, resolve));
  const cut = () => sockets.forEach((socket) => socket.destroy());
  return {
    port: (proxy.address() as AddressInfo).port,
    cut,
    close: () => {
      cut();
      proxy.close();
    },
  };
}

/** Faz a jogada desta página, se for a vez dela, só com o que está na tela. */
async function takeTurn(page: Page) {
  if ((await page.locator('.status[data-mine="true"]').count()) === 0) return false;
  const playable = page.locator('.card[data-playable="true"]');
  if ((await playable.count()) > 0) {
    // Só a borda esquerda fica visível quando as cartas se sobrepõem.
    await playable.first().click({ position: { x: 12, y: 40 }, timeout: 1000 });
    // Escolhe cor ou pessoa e, no Roubo, também a carta que vai em troca.
    const option = page.getByRole("dialog").locator(".picker-options button").first();
    while (await option.isVisible()) await option.click({ timeout: 1000 });
  } else {
    await page.getByRole("button", { name: /^Comprar/ }).click();
  }
  return true;
}

test("dois navegadores entram na mesma sala pelo link e se veem", async ({ browser }) => {
  const ana = await enter(browser, COMPUTER, "Ana");
  const beto = await enter(browser, PHONE, "Beto", ana.url());

  await expect(ana.locator(".player-list li")).toHaveText([/^Ana \(você\)/, "Beto"]);
  await expect(beto.locator(".player-list li")).toHaveText([/^Ana/, "Beto (você)"]);

  await ana.getByRole("button", { name: "Sair da sala" }).click();
  await expect(beto.locator(".player-list li")).toHaveText([/^Beto \(você\)/]);
  await expect(beto.getByRole("group", { name: "Cartas iniciais" })).toBeVisible();
});

test("celular e computador jogam uma partida completa e pedem revanche", async ({ browser }) => {
  test.setTimeout(120_000);
  const ana = await enter(browser, COMPUTER, "Ana");
  const beto = await enter(browser, PHONE, "Beto", ana.url());
  const errors: Error[] = [];
  for (const page of [ana, beto]) page.on("pageerror", (error) => errors.push(error));

  await ana.getByRole("group", { name: "Cartas iniciais" }).getByRole("radio", { name: "5" }).click();
  await ana.getByRole("group", { name: "Acumular +2 e +4" }).getByRole("radio", { name: "Sim" }).click();
  await ana.getByRole("group", { name: "Trocar as mãos com 7 e 0" }).getByRole("radio", { name: "Sim" }).click();
  for (const name of ["Fúria", "Espelho", "Roubo", "Duelo", "Neblina"]) {
    await ana.getByRole("switch", { name }).click();
    await expect(ana.getByRole("switch", { name })).toBeChecked();
  }
  await expect(beto.locator(".specials small")).toHaveText(Array(5).fill("No jogo"));
  await expect(beto.locator(".rules-summary")).toContainText(/\+4Sim.*7 e 0Sim.*Cartas iniciais5/);
  await ana.getByRole("button", { name: "Começar partida" }).click();
  await expect(ana.locator(".hand li")).toHaveCount(5);
  await expect(beto.locator(".hand li")).toHaveCount(5);

  await beto.getByRole("button", { name: "Cartas", exact: true }).click();
  await expect(beto.getByRole("dialog")).toContainText("Devolva a compra inteira");
  await beto.getByRole("button", { name: "Voltar ao jogo" }).click();

  await ana.getByRole("button", { name: "Reagir" }).click();
  await ana.getByRole("button", { name: "Fogo" }).click();
  await expect(beto.locator(".opponent .reaction")).toHaveText("🔥");
  await expect(beto.locator(".reaction")).toHaveCount(0);

  const finished = ana.getByRole("button", { name: "Jogar de novo" });
  await expect(async () => {
    for (const page of [ana, beto]) {
      // A vez pode mudar entre olhar a tela e clicar; nesse caso, tenta de novo.
      // Quem fica com uma carta avisa, como no jogo de verdade.
      const announce = page.getByRole("button", { name: "Última carta!" });
      if (await announce.isVisible()) await announce.click({ timeout: 500 }).catch(() => {});
      await takeTurn(page).catch(() => {});
    }
    await expect(finished).toBeVisible({ timeout: 1 });
  }).toPass({ timeout: 100_000, intervals: [50] });

  await expect(ana.getByRole("heading", { level: 1 })).toHaveText(/venceu/);
  await expect(beto.locator(".scoreboard li")).toHaveText([/1 vitória$/, /0 vitórias$/]);
  await finished.click();
  await expect(beto.locator(".hand li")).toHaveCount(5);
  expect(errors).toEqual([]);
});

test("quem recarrega ou perde a conexão volta para a mesma mão", async ({ browser }) => {
  const ana = await enter(browser, COMPUTER, "Ana");
  const link = await openLink();
  const beto = await enter(browser, PHONE, "Beto", ana.url().replace(/:\d+/, `:${link.port}`));
  await ana.getByRole("group", { name: "Tempo por jogada" }).getByRole("radio", { name: "60 s" }).click();
  await ana.getByRole("button", { name: "Começar partida" }).click();
  await expect(beto.getByRole("timer")).toBeVisible();
  const hand = () => beto.locator(".hand .card").evaluateAll((cards) => cards.map((c) => c.getAttribute("aria-label")));
  await expect(beto.locator(".hand li")).toHaveCount(7);
  const before = await hand();

  await beto.reload();
  await expect(beto.locator(".hand li")).toHaveCount(7);
  expect(await hand()).toEqual(before);

  link.cut();
  await expect(beto.getByText("Sem conexão. Tentando voltar")).toBeVisible();
  await expect(beto.getByText("Sem conexão. Tentando voltar")).toBeHidden();
  expect(await hand()).toEqual(before);
  await expect(ana.locator(".opponent")).not.toContainText("sem conexão");

  // Quem criou a sala sai: Beto fica sozinho, vence e passa a controlar a sala.
  await ana.getByRole("button", { name: "Sair" }).click();
  await ana.getByRole("button", { name: "Sair mesmo?" }).click();
  await expect(ana.getByText("Você saiu da sala.")).toBeVisible();
  await expect(beto.getByRole("heading", { name: "Você venceu!" })).toBeVisible();
  await expect(beto.getByRole("button", { name: "Esperando mais um jogador" })).toBeVisible();
  link.close();
});

test("uma pessoa completa a sala com bots, e eles jogam sozinhos", async ({ browser }) => {
  const ana = await enter(browser, PHONE, "Ana");
  const add = ana.getByRole("button", { name: "Adicionar bot" });
  const players = ana.locator(".player-list li");
  for (let count = 2; count <= 6; count++) {
    await add.click();
    await expect(players).toHaveCount(count);
  }
  await expect(add).toBeHidden();
  await ana.getByRole("button", { name: "Remover Bot Brasa" }).click();
  await expect(players).toHaveCount(5);

  await ana.getByRole("button", { name: "Começar partida" }).click();
  await expect(ana.locator(".opponent")).toHaveCount(4);
  // A vez dá a volta na mesa: chega à Ana, passa pelos bots e volta.
  const mine = ana.locator('.status[data-mine="true"]');
  await expect(mine).toBeVisible({ timeout: 20_000 });
  await expect(async () => {
    await takeTurn(ana).catch(() => {});
    await expect(mine).toBeHidden({ timeout: 500 });
  }).toPass();
  await expect(mine).toBeVisible({ timeout: 20_000 });
});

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

/** Faz a jogada desta página, se for a vez dela, só com o que está na tela. */
async function takeTurn(page: Page) {
  if ((await page.locator('.status[data-mine="true"]').count()) === 0) return false;
  const playable = page.locator('.card[data-playable="true"]');
  if ((await playable.count()) > 0) {
    // Só a borda esquerda fica visível quando as cartas se sobrepõem.
    await playable.first().click({ position: { x: 12, y: 40 }, timeout: 1000 });
    const picker = page.getByRole("dialog");
    if (await picker.isVisible()) await picker.getByRole("button", { name: "azul" }).click();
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
  await expect(beto.locator(".rules-summary")).toContainText(/\+4Sim.*Cartas iniciais5/);
  await ana.getByRole("button", { name: "Começar partida" }).click();
  await expect(ana.locator(".hand li")).toHaveCount(5);
  await expect(beto.locator(".hand li")).toHaveCount(5);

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
  await finished.click();
  await expect(beto.locator(".hand li")).toHaveCount(5);
  expect(errors).toEqual([]);
});

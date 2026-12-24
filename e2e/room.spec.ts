import { expect, test } from "@playwright/test";

test("dois navegadores entram na mesma sala pelo link e se veem", async ({ browser }) => {
  const ana = await (await browser.newContext()).newPage();
  const beto = await (await browser.newContext({ viewport: { width: 375, height: 667 } })).newPage();

  await ana.goto("/");
  await ana.getByLabel("Seu apelido").fill("Ana");
  await ana.getByRole("button", { name: "Criar sala" }).click();
  await expect(ana.getByTestId("code")).toHaveText(/^[A-Z]{6}$/);

  await beto.goto(ana.url());
  await beto.getByLabel("Seu apelido").fill("Beto");
  await beto.getByRole("button", { name: "Entrar na sala" }).click();

  await expect(ana.getByRole("listitem")).toHaveText(["Ana (você) · controla a sala", "Beto"]);
  await expect(beto.getByRole("listitem")).toHaveText(["Ana · controla a sala", "Beto (você)"]);

  await ana.getByRole("button", { name: "Sair" }).click();
  await expect(beto.getByRole("listitem")).toHaveText(["Beto (você) · controla a sala"]);
});

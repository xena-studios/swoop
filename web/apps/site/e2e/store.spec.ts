// The store's Buy buttons, with the service stood in for: what's asked for, where it goes, and
// what's said when it can't.
import { expect, test } from "@playwright/test";

const API = "https://api.swoopclient.com/v1/checkout";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type" };

test("Buy asks for a Minecraft name and opens PayNow's checkout", async ({ page }) => {
  let asked: unknown;
  await page.route(API, (route) => {
    asked = route.request().postDataJSON();
    return route.fulfill({ headers: cors, json: { url: "https://checkout.paynow.gg/?token=t" } });
  });
  await page.route("https://checkout.paynow.gg/**", (route) => route.fulfill({ body: "PayNow" }));
  await page.goto("/store/item/cape-frost/");
  await page.getByRole("button", { name: "Buy for $2.99" }).click();
  const dialog = page.getByRole("dialog", { name: "Frost $2.99" });
  await dialog.getByLabel("Minecraft name").fill("MrZCookie");
  await dialog.getByRole("button", { name: "Go to checkout" }).click();
  await page.waitForURL("https://checkout.paynow.gg/?token=t");
  expect(asked).toEqual({ item: "cape-frost", username: "MrZCookie" });
});

test("a pack of Coins is asked for as a pack, and a wrong name can be fixed", async ({ page }) => {
  const asked: unknown[] = [];
  await page.route(API, (route) => {
    asked.push(route.request().postDataJSON());
    return route.fulfill({
      status: 404,
      headers: cors,
      json: { error: "no_such_player", message: "There's no Minecraft account with that name." },
    });
  });
  await page.goto("/store/coins/");
  await page.getByRole("button", { name: "Buy for $24.99" }).click();
  const dialog = page.getByRole("dialog", { name: "2,700 Coins $24.99" });
  await dialog.getByLabel("Minecraft name").fill("nobody");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText("There's no Minecraft account with that name.");
  await expect(dialog.getByRole("button", { name: "Go to checkout" })).toBeEnabled();
  expect(asked).toEqual([{ pack: "coins-2500", username: "nobody" }]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("every page names the merchant of record, with its terms", async ({ page }) => {
  for (const path of ["/", "/store/", "/store/item/bundle-winter/"]) {
    await page.goto(path);
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("PayNow.gg is the Merchant of Record for all purchases");
    for (const url of ["legal/buyer-agreement", "terms-of-use", "privacy-policy"]) {
      await expect(footer.locator(`a[href="https://paynow.gg/${url}"]`)).toBeVisible();
    }
  }
});

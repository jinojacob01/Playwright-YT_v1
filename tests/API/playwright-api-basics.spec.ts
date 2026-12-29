import { test as base, expect as baseExpect, APIRequestContext } from "@playwright/test";
import { BASE_URL, DEFAULT_HEADERS, buildPet, getUntilStatus, uniqueId } from "./helpers/petstore";

/*
 * CHEAT SHEET: the common Playwright API testing features, each in a small example.
 * Run only this file:  npx playwright test API/playwright-api-basics
 */

// Custom fixture: "petId" gives a test a ready-made pet and deletes it afterwards.
const test = base.extend<{ petId: number }>({
  petId: async ({ request }, use) => {
    const pet = buildPet();
    await baseExpect(await request.post("pet", { data: pet })).toBeOK();
    await getUntilStatus(request, `pet/${pet.id}`, 200);
    await use(pet.id); // the test runs here
    await request.delete(`pet/${pet.id}`);
  },
});

// Custom assertion: expect(5).toBeBetween(1, 10)
const expect = baseExpect.extend({
  toBeBetween(received: number, min: number, max: number) {
    return {
      pass: received >= min && received <= max,
      message: () => `expected ${received} to be between ${min} and ${max}`,
    };
  },
});

test.use({ baseURL: BASE_URL, extraHTTPHeaders: DEFAULT_HEADERS });

test.describe("Requests and responses", () => {
  test("everything you can read from a response", async ({ request }) => {
    const response = await request.get("store/inventory");

    expect(response.ok()).toBe(true); // true when status is 200-299
    expect(response.status()).toBe(200); // status number
    expect(response.statusText()).toBe("OK"); // status text
    expect(response.url()).toBe(`${BASE_URL}store/inventory`); // final address
    expect(response.headers()["content-type"]).toBe("application/json"); // headers as an object
    expect(response.headersArray().length).toBeGreaterThan(0); // headers as a list
    expect(typeof (await response.json())).toBe("object"); // body as an object
    expect(typeof (await response.text())).toBe("string"); // body as text
    expect(await response.body()).toBeInstanceOf(Buffer); // body as raw bytes
  });

  test("fetch() can send any HTTP method", async ({ request }) => {
    const response = await request.fetch("store/inventory", { method: "GET" });
    expect(response.status()).toBe(200);
  });

  test("timeout and failOnStatusCode options", async ({ request }) => {
    await expect(await request.get("store/inventory", { timeout: 20_000 })).toBeOK();

    // Normally a 404 is just a response. With failOnStatusCode it becomes an error.
    await expect(
      request.get(`pet/${uniqueId()}`, { failOnStatusCode: true }),
    ).rejects.toThrow(/404/);
  });

  test("response time is acceptable", async ({ request }) => {
    const start = Date.now();
    await request.get("store/inventory");
    expect(Date.now() - start).toBeLessThan(10_000); // generous, because the server is public
  });

  test("your own request context with different headers", async ({ playwright }) => {
    const api = await playwright.request.newContext({
      baseURL: BASE_URL,
      extraHTTPHeaders: { Authorization: "Bearer my-token" }, // how a token is usually sent
    });
    await expect(await api.get("store/inventory")).toBeOK();
    await api.dispose(); // close it when you made it yourself
  });

  test("using a custom fixture", async ({ request, petId }) => {
    const response = await request.get(`pet/${petId}`);
    expect((await response.json()).id).toBe(petId);
  });
});

test.describe("beforeAll and afterAll", () => {
  test.describe.configure({ mode: "serial" }); // run these tests in order, in one worker
  let api: APIRequestContext;

  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({ baseURL: BASE_URL }); // once, before all tests here
  });
  test.afterAll(async () => {
    await api.dispose(); // once, after all tests here
  });

  test("first test uses the shared context", async () => {
    await expect(await api.get("store/inventory")).toBeOK();
  });
  test("second test uses the same context", async () => {
    await expect(await api.get("user/logout")).toBeOK();
  });
});

// These use a fixed object, so you can study the assertions without the network.
test.describe("Assertions", () => {
  const pet = {
    id: 10,
    name: "Bruno",
    price: 0.1 + 0.2, // really 0.30000000000000004
    owner: null,
    tags: ["small", "friendly"],
    category: { id: 1, name: "Dogs" },
  };

  test("equality", () => {
    expect(pet.id).toBe(10); // exactly the same simple value
    expect(pet.category).toEqual({ id: 1, name: "Dogs" }); // same content, for objects and lists
    expect({ a: 1, b: undefined }).toEqual({ a: 1 }); // toEqual ignores undefined fields
    expect({ a: 1, b: undefined }).not.toStrictEqual({ a: 1 }); // toStrictEqual does not
    expect(pet).toMatchObject({ name: "Bruno" }); // contains at least these fields
  });

  test("fields, lists and text", () => {
    expect(pet).toHaveProperty("category.name", "Dogs"); // nested field with this value
    expect(pet.tags).toHaveLength(2); // number of items
    expect(pet.tags).toContain("small"); // list has this item
    expect([pet.category]).toContainEqual({ id: 1, name: "Dogs" }); // list has an equal object
    expect(pet.name).toContain("run"); // text includes this part
    expect(pet.name).toMatch(/^B/); // text matches a pattern
  });

  test("numbers", () => {
    expect(pet.id).toBeGreaterThan(9);
    expect(pet.id).toBeGreaterThanOrEqual(10);
    expect(pet.id).toBeLessThan(11);
    expect(pet.id).toBeLessThanOrEqual(10);
    expect(pet.price).toBeCloseTo(0.3); // almost equal, for decimals
    expect(pet.id).toBeBetween(1, 10); // our custom assertion from the top of this file
  });

  test("empty, missing, yes and no", () => {
    expect(pet.owner).toBeNull(); // is null
    expect(pet.name).toBeDefined(); // is not undefined
    expect((pet as Record<string, unknown>).color).toBeUndefined(); // does not exist
    expect(pet.name).toBeTruthy(); // counts as true (not empty, 0, null...)
    expect("").toBeFalsy(); // counts as false
  });

  test("flexible matching when you do not know the exact value", () => {
    expect(pet).toEqual({
      id: expect.any(Number), // any number
      name: expect.stringMatching(/^[A-Z]/), // text that starts with a capital letter
      price: expect.anything(), // anything except null and undefined
      owner: null,
      tags: expect.arrayContaining(["friendly"]), // list that includes this item
      category: expect.objectContaining({ name: expect.stringContaining("Dog") }),
    });
  });

  test("errors", () => {
    expect(() => JSON.parse("{bad")).toThrow(SyntaxError); // the function throws this error
  });
});

test.describe("API and browser together", () => {
  test("mock an API reply, so the real server is never called", async ({ page }) => {
    await page.route("**/v2/pet/1", (route) =>
      route.fulfill({ json: { id: 1, name: "Fake dog" }, headers: { "Access-Control-Allow-Origin": "*" } }),
    );
    await page.setContent("<button>Load</button><p></p>");
    await page.evaluate((url) => {
      document.querySelector("button")!.onclick = async () => {
        document.querySelector("p")!.textContent = (await (await fetch(url)).json()).name;
      };
    }, `${BASE_URL}pet/1`);

    // Start waiting BEFORE the click, otherwise the reply can be missed
    const responsePromise = page.waitForResponse("**/v2/pet/1");
    await page.getByRole("button", { name: "Load" }).click();
    const response = await responsePromise;

    expect(response.status()).toBe(200);
    await expect(page.locator("p")).toHaveText("Fake dog"); // the page shows the mocked name
  });
});

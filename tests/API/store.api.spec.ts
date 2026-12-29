import { test, expect } from "@playwright/test";
import {
  BASE_URL, DEFAULT_HEADERS, Order, buildOrder, getUntilStatus, uniqueId,
} from "./helpers/petstore";

/*
 * STORE endpoints
 * Run only this file:  npx playwright test API/store
 */
test.use({ baseURL: BASE_URL, extraHTTPHeaders: DEFAULT_HEADERS });

let createdOrderIds: number[] = [];

test.beforeEach(() => {
  createdOrderIds = [];
});

test.afterEach(async ({ request }) => {
  for (const id of createdOrderIds) await request.delete(`store/order/${id}`);
});

test.describe("GET /store/inventory", () => {
  test("returns a number for every status", async ({ request }) => {
    const response = await request.get("store/inventory");

    expect(response.status()).toBe(200);
    const inventory: Record<string, number> = await response.json();
    expect(Object.keys(inventory).length).toBeGreaterThan(0); // at least one status
    for (const [status, count] of Object.entries(inventory)) {
      // The second value is a message shown if the check fails
      expect(Number.isInteger(count), `count for "${status}" is a whole number`).toBe(true);
    }
  });

  test("cannot return XML", async ({ request }) => {
    const response = await request.get("store/inventory", { headers: { Accept: "application/xml" } });
    expect(response.status()).toBe(406); // 406 = Not Acceptable (format not available)
  });

  test("DELETE is not allowed", async ({ request }) => {
    expect((await request.delete("store/inventory")).status()).toBe(405);
  });
});

test.describe("POST /store/order", () => {
  for (const status of ["placed", "approved", "delivered"] as const) {
    test(`places an order with status "${status}"`, async ({ request }) => {
      const order = buildOrder({ status });
      createdOrderIds.push(order.id);

      const response = await request.post("store/order", { data: order });

      expect(response.status()).toBe(200);
      const body: Order = await response.json();
      // shipDate comes back written differently (+00:00, not Z), so only check that it is text here
      expect(body).toEqual({ ...order, shipDate: expect.any(String) });
      // Same moment in time, even though the text is different
      expect(new Date(body.shipDate).getTime()).toBe(new Date(order.shipDate).getTime());
    });
  }

  test("rejects broken JSON", async ({ request }) => {
    const response = await request.post("store/order", {
      headers: { "Content-Type": "application/json" },
      data: Buffer.from("{bad json"),
    });
    expect(response.status()).toBe(400);
  });

  test("rejects an empty request", async ({ request }) => {
    expect((await request.post("store/order")).status()).toBe(415);
  });
});

test.describe("GET /store/order/{orderId}", () => {
  // petstore.json says to use IDs 1-10, but everybody uses those, so another person could
  // change them during our test. The server also accepts bigger IDs, so we use unique ones.
  test("returns the order", async ({ request }) => {
    const order = buildOrder();
    createdOrderIds.push(order.id);
    await expect(await request.post("store/order", { data: order })).toBeOK();

    const response = await getUntilStatus(request, `store/order/${order.id}`, 200);

    const body: Order = await response.json();
    expect(body).toMatchObject({ id: order.id, petId: order.petId, quantity: order.quantity });
    expect(["placed", "approved", "delivered"]).toContain(body.status);
    expect(body.complete).toBeTruthy(); // true (or any "yes-like" value)
  });

  test("returns XML when asked", async ({ request }) => {
    const order = buildOrder();
    createdOrderIds.push(order.id);
    await expect(await request.post("store/order", { data: order })).toBeOK();
    await getUntilStatus(request, `store/order/${order.id}`, 200);

    const response = await request.get(`store/order/${order.id}`, {
      headers: { Accept: "application/xml" },
    });

    expect(response.headers()["content-type"]).toContain("xml");
    expect(await response.text()).toContain(`<id>${order.id}</id>`);
  });

  // 0 is just below the smallest allowed ID: this is called a boundary test
  for (const id of [0, -1, uniqueId()]) {
    test(`returns 404 for ${id > 0 ? "an unknown ID" : `ID ${id}`}`, async ({ request }) => {
      const response = await request.get(`store/order/${id}`);
      expect(response.status()).toBe(404);
      expect(await response.json()).toHaveProperty("message", "Order not found");
    });
  }
});

test.describe("DELETE /store/order/{orderId}", () => {
  test("deletes the order", async ({ request }) => {
    const order = buildOrder();
    createdOrderIds.push(order.id);
    await expect(await request.post("store/order", { data: order })).toBeOK();
    await getUntilStatus(request, `store/order/${order.id}`, 200);

    const response = await request.delete(`store/order/${order.id}`);

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ code: 200, message: String(order.id) });
    await getUntilStatus(request, `store/order/${order.id}`, 404);
  });

  test("returns 404 for an order that does not exist", async ({ request }) => {
    const response = await request.delete(`store/order/${uniqueId()}`);
    expect(response.status()).toBe(404);
    // The i ignores capital letters: matches "Order Not Found" and "order not found"
    expect((await response.json()).message).toMatch(/order not found/i);
  });
});

// See the note in pet.api.spec.ts about test.fail()
test.describe("Known bugs: server does not follow petstore.json", () => {
  test.fail();

  test("inventory without api_key should be refused with 401 (returns 200)", async ({ playwright }) => {
    // A new context does not have the api_key header from test.use()
    const noAuth = await playwright.request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: {} });
    const status = (await noAuth.get("store/inventory")).status();
    await noAuth.dispose();
    expect(status).toBe(401);
  });

  test("POST with text as quantity should return 400 (returns 500)", async ({ request }) => {
    const response = await request.post("store/order", { data: { quantity: "abc" } });
    expect(response.status()).toBe(400);
  });

  test("GET with a text ID should return 400 (returns 404)", async ({ request }) => {
    expect((await request.get("store/order/abc")).status()).toBe(400);
  });

  test("DELETE with a negative ID should return 400 (returns 404)", async ({ request }) => {
    expect((await request.delete("store/order/-1")).status()).toBe(400);
  });

  test("DELETE with a text ID should return 400 (returns 404)", async ({ request }) => {
    expect((await request.delete("store/order/abc")).status()).toBe(400);
  });
});

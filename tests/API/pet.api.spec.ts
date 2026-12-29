import { test, expect } from "@playwright/test";
import {
  BASE_URL, DEFAULT_HEADERS, Pet, buildPet, expectPetShape, getUntilStatus, uniqueId,
} from "./helpers/petstore";

/*
 * PET endpoints
 * Run only this file:  npx playwright test API/pet
 */
test.use({ baseURL: BASE_URL, extraHTTPHeaders: DEFAULT_HEADERS });

// IDs of pets made by the running test. afterEach deletes them, even if the test fails.
let createdPetIds: number[] = [];

test.beforeEach(() => {
  createdPetIds = [];
});

test.afterEach(async ({ request }) => {
  for (const id of createdPetIds) await request.delete(`pet/${id}`);
});

test.describe("POST /pet", () => {
  test("creates a pet with all fields", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);

    const response = await request.post("pet", { data: pet });

    await expect(response).toBeOK(); // status is 200-299
    expect(response.status()).toBe(200); // status is exactly 200
    expect(response.headers()["content-type"]).toContain("application/json"); // reply is JSON
    expect(await response.json()).toEqual(pet); // every field we sent came back the same
  });

  test("creates a pet with only the required fields", async ({ request }) => {
    const pet = { id: uniqueId(), name: "minimal", photoUrls: [] };
    createdPetIds.push(pet.id);

    const response = await request.post("pet", { data: pet });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject(pet); // contains our fields, extra fields are allowed
    expect(body).not.toHaveProperty("status"); // a field we did not send is not invented
  });

  // Data-driven: the loop makes one separate test for each status
  for (const status of ["available", "pending", "sold"] as const) {
    test(`accepts status "${status}"`, async ({ request }) => {
      const pet = buildPet({ status });
      createdPetIds.push(pet.id);

      const response = await request.post("pet", { data: pet });

      expect(response.status()).toBe(200);
      expect(await response.json()).toHaveProperty("status", status); // field exists with this value
    });
  }

  test("accepts an XML body", async ({ request }) => {
    const id = uniqueId();
    createdPetIds.push(id);

    const response = await request.post("pet", {
      headers: { "Content-Type": "application/xml" },
      data: `<Pet><id>${id}</id><name>xml-dog</name><photoUrls></photoUrls><status>available</status></Pet>`,
    });

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ id, name: "xml-dog" });
  });

  test("rejects broken JSON", async ({ request }) => {
    const response = await request.post("pet", {
      headers: { "Content-Type": "application/json" },
      data: Buffer.from("{bad json"), // a Buffer is sent exactly as it is
    });

    await expect(response).not.toBeOK(); // status is NOT 200-299
    expect(response.status()).toBe(400);
    expect(await response.json()).toHaveProperty("message", "bad input");
  });

  test("rejects an unsupported content type", async ({ request }) => {
    const response = await request.post("pet", {
      headers: { "Content-Type": "text/plain" },
      data: "hello",
    });
    expect(response.status()).toBe(415); // 415 = Unsupported Media Type
  });

  test("rejects an empty request", async ({ request }) => {
    const response = await request.post("pet");
    expect(response.status()).toBe(415);
  });
});

test.describe("PUT /pet", () => {
  test("updates an existing pet", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();

    const updated: Pet = { ...pet, name: "renamed", status: "sold" };
    const response = await request.put("pet", { data: updated });

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(updated);

    // Read it again to prove the change was really saved.
    // expect.poll repeats the function until the value matches or time runs out.
    await expect
      .poll(async () => (await (await request.get(`pet/${pet.id}`)).json()).name, { timeout: 15_000 })
      .toBe("renamed");
  });

  test("rejects broken JSON", async ({ request }) => {
    const response = await request.put("pet", {
      headers: { "Content-Type": "application/json" },
      data: Buffer.from("{bad json"),
    });
    expect(response.status()).toBe(400);
  });
});

test.describe("GET /pet/{petId}", () => {
  test("returns the pet", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();

    const response = await getUntilStatus(request, `pet/${pet.id}`, 200);

    const body: Pet = await response.json();
    expectPetShape(body); // right fields with the right types
    expect(body).toEqual(pet);
    expect(body.tags).toHaveLength(1); // list has exactly 1 item
    expect(body.tags).toContainEqual({ id: 1, name: "friendly" }); // list includes this object
  });

  test("returns XML when asked", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();
    await getUntilStatus(request, `pet/${pet.id}`, 200);

    const response = await request.get(`pet/${pet.id}`, { headers: { Accept: "application/xml" } });

    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("xml");
    expect(await response.text()).toContain(`<name>${pet.name}</name>`); // text() because it is not JSON
  });

  test("returns 404 for a pet that does not exist", async ({ request }) => {
    const response = await request.get(`pet/${uniqueId()}`);
    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({ code: 1, type: "error", message: "Pet not found" });
  });

  test("rejects an ID that is not a number", async ({ request }) => {
    const response = await request.get("pet/abc");
    // Any 4xx code: the request was refused, and the server did not crash
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
  });
});

test.describe("GET /pet/findByStatus", () => {
  for (const status of ["available", "pending", "sold"]) {
    test(`returns only "${status}" pets`, async ({ request }) => {
      const response = await request.get("pet/findByStatus", { params: { status } });

      expect(response.status()).toBe(200);
      const pets: Pet[] = await response.json();
      expect(Array.isArray(pets)).toBe(true); // reply is a list
      // Collect the different statuses; nothing other than the requested one may appear
      const otherStatuses = pets.map((p) => p.status).filter((s) => s !== status);
      expect(otherStatuses).toEqual([]);
    });
  }

  test("supports several statuses at once", async ({ request }) => {
    // URLSearchParams can repeat a name: ?status=pending&status=sold
    const params = new URLSearchParams([["status", "pending"], ["status", "sold"]]);
    const response = await request.get("pet/findByStatus", { params });

    expect(response.status()).toBe(200);
    for (const pet of (await response.json()) as Pet[]) {
      expect(["pending", "sold"]).toContain(pet.status); // value is one of the allowed ones
    }
  });

  test("includes a newly created pet", async ({ request }) => {
    const pet = buildPet({ status: "pending" });
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();

    // toPass repeats the whole block until everything inside it passes
    await expect(async () => {
      const response = await request.get("pet/findByStatus", { params: { status: "pending" } });
      const ids = ((await response.json()) as Pet[]).map((p) => p.id);
      expect(ids).toContain(pet.id);
    }).toPass({ timeout: 15_000 });
  });
});

test.describe("GET /pet/findByTags (deprecated)", () => {
  test("returns only pets that have the tag", async ({ request }) => {
    const tag = `tag-${uniqueId()}`;
    const pet = buildPet({ tags: [{ id: 5, name: tag }] });
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();

    await expect(async () => {
      const response = await request.get("pet/findByTags", { params: { tags: tag } });
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual([pet]); // our pet and nothing else
    }).toPass({ timeout: 15_000 });
  });

  test("returns an empty list for an unknown tag", async ({ request }) => {
    const response = await request.get("pet/findByTags", { params: { tags: `none-${uniqueId()}` } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toHaveLength(0);
  });
});

test.describe("POST /pet/{petId} (form data)", () => {
  test("updates name and status", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();
    await getUntilStatus(request, `pet/${pet.id}`, 200);

    // "form" sends the data like an HTML form instead of JSON
    const response = await request.post(`pet/${pet.id}`, { form: { name: "form-name", status: "sold" } });

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ code: 200, message: String(pet.id) });
    await expect
      .poll(async () => (await request.get(`pet/${pet.id}`)).json(), { timeout: 15_000 })
      .toMatchObject({ name: "form-name", status: "sold" });
  });

  test("returns 404 for a pet that does not exist", async ({ request }) => {
    const response = await request.post(`pet/${uniqueId()}`, { form: { name: "nobody" } });
    expect(response.status()).toBe(404);
  });
});

test.describe("POST /pet/{petId}/uploadImage", () => {
  test("uploads a file with extra text", async ({ request }) => {
    const buffer = Buffer.from("pretend this is a picture");

    // "multipart" is used for file uploads
    const response = await request.post(`pet/${uniqueId()}/uploadImage`, {
      multipart: {
        additionalMetadata: "my dog",
        file: { name: "dog.png", mimeType: "image/png", buffer },
      },
    });

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.message).toContain("additionalMetadata: my dog");
    expect(body.message).toMatch(new RegExp(`dog\\.png, ${buffer.length} bytes`)); // matches a pattern
  });

  test("rejects a request without a form", async ({ request }) => {
    const response = await request.post(`pet/${uniqueId()}/uploadImage`);
    expect(response.status()).toBe(415);
  });
});

test.describe("DELETE /pet/{petId}", () => {
  test("deletes the pet", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    await expect(await request.post("pet", { data: pet })).toBeOK();
    await getUntilStatus(request, `pet/${pet.id}`, 200);

    const response = await request.delete(`pet/${pet.id}`);

    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ message: String(pet.id) });
    await getUntilStatus(request, `pet/${pet.id}`, 404); // the pet is really gone
  });

  test("returns 404 with an empty body for a pet that does not exist", async ({ request }) => {
    const response = await request.delete(`pet/${uniqueId()}`);
    expect(response.status()).toBe(404);
    expect(await response.text()).toBe("");
  });
});

test("PATCH /pet is not allowed", async ({ request }) => {
  const response = await request.patch("pet", { data: {} });
  expect(response.status()).toBe(405); // 405 = Method Not Allowed
});

test("Full pet life: create, read, update, delete", async ({ request }) => {
  const pet = buildPet();
  createdPetIds.push(pet.id);

  // test.step groups actions under a title in the HTML report
  await test.step("create", async () => {
    await expect(await request.post("pet", { data: pet })).toBeOK();
  });
  await test.step("read", async () => {
    const response = await getUntilStatus(request, `pet/${pet.id}`, 200);
    expect(await response.json()).toEqual(pet);
  });
  await test.step("update", async () => {
    const response = await request.put("pet", { data: { ...pet, status: "sold" } });
    expect((await response.json()).status).toBe("sold");
  });
  await test.step("delete", async () => {
    await expect(await request.delete(`pet/${pet.id}`)).toBeOK();
    await getUntilStatus(request, `pet/${pet.id}`, 404);
  });
});

/*
 * KNOWN BUGS: these tests check what petstore.json promises, but the server does something else.
 * test.fail() means "I expect this test to fail", so the run stays green.
 * If the server is fixed, Playwright reports the test, and you can remove test.fail().
 */
test.describe("Known bugs: server does not follow petstore.json", () => {
  test.fail();

  test("POST without the required name should return 405 (returns 200)", async ({ request }) => {
    const id = uniqueId();
    createdPetIds.push(id);
    const response = await request.post("pet", { data: { id, photoUrls: [] } });
    expect(response.status()).toBe(405);
  });

  test("POST with a status not in the list should return 405 (returns 200)", async ({ request }) => {
    const id = uniqueId();
    createdPetIds.push(id);
    const response = await request.post("pet", { data: { id, name: "x", photoUrls: [], status: "weird" } });
    expect(response.status()).toBe(405);
  });

  test("POST with a text ID should return 405 (returns 500)", async ({ request }) => {
    const response = await request.post("pet", { data: { id: "abc", name: "x", photoUrls: [] } });
    expect(response.status()).toBe(405);
  });

  test("PUT for a missing pet should return 404 (creates it, 200)", async ({ request }) => {
    const pet = buildPet();
    createdPetIds.push(pet.id);
    const response = await request.put("pet", { data: pet });
    expect(response.status()).toBe(404);
  });

  test("GET with a text ID should return 400 (returns 404)", async ({ request }) => {
    expect((await request.get("pet/abc")).status()).toBe(400);
  });

  test("DELETE with a text ID should return 400 (returns 404)", async ({ request }) => {
    expect((await request.delete("pet/abc")).status()).toBe(400);
  });

  test("findByStatus with a wrong status should return 400 (returns 200)", async ({ request }) => {
    const response = await request.get("pet/findByStatus", { params: { status: "bogus" } });
    expect(response.status()).toBe(400);
  });

  test("findByStatus without status should return 400 (returns 200)", async ({ request }) => {
    expect((await request.get("pet/findByStatus")).status()).toBe(400);
  });

  test("findByTags without tags should return 400 (returns 200)", async ({ request }) => {
    expect((await request.get("pet/findByTags")).status()).toBe(400);
  });
});

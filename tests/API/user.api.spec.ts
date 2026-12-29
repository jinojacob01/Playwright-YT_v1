import { test, expect } from "@playwright/test";
import {
  BASE_URL, DEFAULT_HEADERS, User, buildUser, getUntilStatus, uniqueId,
} from "./helpers/petstore";

/*
 * USER endpoints
 * Run only this file:  npx playwright test API/user
 */
test.use({ baseURL: BASE_URL, extraHTTPHeaders: DEFAULT_HEADERS });

let createdUsernames: string[] = [];

test.beforeEach(() => {
  createdUsernames = [];
});

test.afterEach(async ({ request }) => {
  for (const name of createdUsernames) await request.delete(`user/${name}`);
});

test.describe("POST /user", () => {
  test("creates a user", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);

    const response = await request.post("user", { data: user });

    expect(response.status()).toBe(200);
    // The reply does not contain the user, only their ID as text
    expect(await response.json()).toEqual({ code: 200, type: "unknown", message: String(user.id) });
    const saved = await getUntilStatus(request, `user/${user.username}`, 200);
    expect(await saved.json()).toEqual(user);
  });

  test("rejects broken JSON", async ({ request }) => {
    const response = await request.post("user", {
      headers: { "Content-Type": "application/json" },
      data: Buffer.from("{bad json"),
    });
    expect(response.status()).toBe(400);
  });

  test("rejects an empty request", async ({ request }) => {
    expect((await request.post("user")).status()).toBe(415);
  });
});

// Both endpoints do the same job, so the same tests run for each one
for (const endpoint of ["createWithArray", "createWithList"]) {
  test.describe(`POST /user/${endpoint}`, () => {
    test("creates several users", async ({ request }) => {
      const users = [buildUser(), buildUser()];
      createdUsernames.push(...users.map((u) => u.username));

      const response = await request.post(`user/${endpoint}`, { data: users });

      expect(response.status()).toBe(200);
      expect(await response.json()).toHaveProperty("message", "ok");
      for (const user of users) {
        const saved = await getUntilStatus(request, `user/${user.username}`, 200);
        expect(await saved.json()).toEqual(user);
      }
    });

    test("accepts an empty list", async ({ request }) => {
      const response = await request.post(`user/${endpoint}`, { data: [] });
      expect(response.status()).toBe(200);
    });

    test("known bug: one object instead of a list crashes the server (500)", async ({ request }) => {
      test.fail(); // here it marks only this one test
      const response = await request.post(`user/${endpoint}`, { data: buildUser() });
      expect(response.status()).toBeLessThan(500); // bad input should give 4xx, never 5xx
    });
  });
}

test.describe("GET /user/{username}", () => {
  test("returns the user with the right field types", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);
    await expect(await request.post("user", { data: user })).toBeOK();

    const response = await getUntilStatus(request, `user/${user.username}`, 200);

    const body: User = await response.json();
    // expect.soft notes a failure but continues, so one run shows every wrong field
    expect.soft(body.id).toBe(user.id);
    expect.soft(body.username).toBe(user.username);
    expect.soft(body.email).toMatch(/^\S+@\S+\.\S+$/); // looks like an email address
    expect.soft(typeof body.userStatus).toBe("number");
  });

  test("returns 404 for an unknown user", async ({ request }) => {
    const response = await request.get(`user/nobody_${uniqueId()}`);
    expect(response.status()).toBe(404);
    expect(await response.json()).toHaveProperty("message", "User not found");
  });
});

test.describe("PUT /user/{username}", () => {
  test("updates the user", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);
    await expect(await request.post("user", { data: user })).toBeOK();
    await getUntilStatus(request, `user/${user.username}`, 200);

    const response = await request.put(`user/${user.username}`, { data: { ...user, firstName: "Changed" } });

    expect(response.status()).toBe(200);
    await expect
      .poll(async () => (await request.get(`user/${user.username}`)).json(), { timeout: 15_000 })
      .toEqual({ ...user, firstName: "Changed" }); // only firstName changed
  });

  test("rejects broken JSON", async ({ request }) => {
    const response = await request.put(`user/nobody_${uniqueId()}`, {
      headers: { "Content-Type": "application/json" },
      data: Buffer.from("{bad json"),
    });
    expect(response.status()).toBe(400);
  });
});

test.describe("DELETE /user/{username}", () => {
  test("deletes the user", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);
    await expect(await request.post("user", { data: user })).toBeOK();
    await getUntilStatus(request, `user/${user.username}`, 200);

    const response = await request.delete(`user/${user.username}`);

    expect(response.status()).toBe(200);
    expect(await response.json()).toHaveProperty("message", user.username);
    await getUntilStatus(request, `user/${user.username}`, 404);
  });

  test("returns 404 for an unknown user", async ({ request }) => {
    expect((await request.delete(`user/nobody_${uniqueId()}`)).status()).toBe(404);
  });
});

test.describe("GET /user/login and /user/logout", () => {
  test("logs in and returns a session and headers", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);
    await expect(await request.post("user", { data: user })).toBeOK();

    const response = await request.get("user/login", {
      params: { username: user.username, password: user.password },
    });

    expect(response.status()).toBe(200);
    expect((await response.json()).message).toMatch(/^logged in user session:\d+$/);

    const headers = response.headers(); // header names are always lower case here
    expect(Number(headers["x-rate-limit"])).toBeGreaterThan(0);
    // The session must end in the future
    expect(new Date(headers["x-expires-after"]).getTime()).toBeGreaterThan(Date.now());
  });

  test("logs out", async ({ request }) => {
    const response = await request.get("user/logout");
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ code: 200, message: "ok" });
  });
});

// See the note in pet.api.spec.ts about test.fail()
test.describe("Known bugs: server does not follow petstore.json", () => {
  test.fail();

  test("login with a wrong password should return 400 (returns 200)", async ({ request }) => {
    const params = { username: `nobody_${uniqueId()}`, password: "wrong" };
    expect((await request.get("user/login", { params })).status()).toBe(400);
  });

  test("login without username and password should return 400 (returns 200)", async ({ request }) => {
    expect((await request.get("user/login")).status()).toBe(400);
  });

  test("PUT for an unknown user should return 404 (creates it, 200)", async ({ request }) => {
    const user = buildUser();
    createdUsernames.push(user.username);
    expect((await request.put(`user/${user.username}`, { data: user })).status()).toBe(404);
  });
});

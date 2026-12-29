# Petstore API tests: notes

## Files

| File | What it tests |
|---|---|
| `pet.api.spec.ts` | All `/pet` endpoints |
| `store.api.spec.ts` | All `/store` endpoints |
| `user.api.spec.ts` | All `/user` endpoints |
| `playwright-api-basics.spec.ts` | Cheat sheet: small examples of common methods and assertions |
| `helpers/petstore.ts` | Base URL, types, test data, helper functions |

## Run

```bash
npx playwright test API                      # all API tests
npx playwright test API/pet                  # one file
npx playwright test API -g "DELETE"          # tests with "DELETE" in the name
npx playwright show-report                   # open the report
```

## How an API test works

```ts
test("returns 404 for a missing pet", async ({ request }) => {   // 1. request = API client, no browser
  const response = await request.get("pet/123456789");           // 2. send the request
  expect(response.status()).toBe(404);                           // 3. check the status
  expect(await response.json()).toHaveProperty("message");       // 4. check the body
});
```

## Sending requests

| Code | Use it to |
|---|---|
| `request.get(url)` | Read data |
| `request.post(url, { data })` | Create data |
| `request.put(url, { data })` | Replace data |
| `request.patch(url, { data })` | Change part of the data |
| `request.delete(url)` | Delete data |
| `request.fetch(url, { method })` | Send any method |

| Option | Meaning |
|---|---|
| `data` | JSON body |
| `form` | HTML form body |
| `multipart` | File upload |
| `params` | Adds `?name=value` to the URL |
| `headers` | Extra headers for this request |
| `timeout` | Longest time to wait, in milliseconds |
| `failOnStatusCode: true` | Throw an error unless the status is 2xx or 3xx |

## Reading the response

| Code | Gives you |
|---|---|
| `response.status()` | Status number, such as 200 |
| `response.statusText()` | Status text, such as "OK" |
| `response.ok()` | `true` if the status is 200-299 |
| `response.headers()` | Headers (names in lower case) |
| `await response.json()` | Body as an object |
| `await response.text()` | Body as text (use for XML) |
| `await response.body()` | Body as raw bytes (use for files) |
| `response.url()` | Final URL |

## Assertions in simple terms

**Status**

| Assertion | What it checks |
|---|---|
| `await expect(response).toBeOK()` | Request worked (200-299). Needs `await` |
| `expect(response.status()).toBe(201)` | Status is exactly this number |

**Values and objects**

| Assertion | What it checks |
|---|---|
| `toBe(x)` | Exactly the same simple value (number, text, true/false) |
| `toEqual(obj)` | Object or list has the same content |
| `toStrictEqual(obj)` | Like `toEqual`, but `undefined` fields count too |
| `toMatchObject(obj)` | Object has at least these fields; extra ones are fine |
| `toHaveProperty("a.b", x)` | Field exists, and has value `x` if you give one |

**Lists and text**

| Assertion | What it checks |
|---|---|
| `toHaveLength(n)` | List or text has `n` items or characters |
| `toContain(x)` | List includes `x`, or text includes `x` |
| `toContainEqual(obj)` | List includes an object with the same content |
| `toMatch(/pattern/)` | Text matches a pattern |

**Numbers**

| Assertion | What it checks |
|---|---|
| `toBeGreaterThan(n)` / `toBeGreaterThanOrEqual(n)` | More than `n` / `n` or more |
| `toBeLessThan(n)` / `toBeLessThanOrEqual(n)` | Less than `n` / `n` or less |
| `toBeCloseTo(n)` | Almost `n`; use for decimals |

**Empty or missing**

| Assertion | What it checks |
|---|---|
| `toBeNull()` | Value is `null` |
| `toBeDefined()` / `toBeUndefined()` | Value exists / does not exist |
| `toBeTruthy()` / `toBeFalsy()` | Counts as true / counts as false (`0`, `""`, `null`...) |

**When you do not know the exact value** (use inside `toEqual` or `toMatchObject`)

| Matcher | Accepts |
|---|---|
| `expect.any(Number)` | Any number (also `String`, `Array`...) |
| `expect.anything()` | Anything except `null` and `undefined` |
| `expect.stringContaining("a")` / `expect.stringMatching(/a/)` | Text that includes / matches |
| `expect.arrayContaining([x])` | List that includes `x` |
| `expect.objectContaining({...})` | Object that has these fields |

**Special**

| Code | What it does |
|---|---|
| `expect(x).not.…` | Checks the opposite |
| `expect.soft(x)` | Notes the failure but continues the test |
| `await expect.poll(fn).toBe(x)` | Repeats `fn` until the value is right |
| `await expect(fn).toPass()` | Repeats a whole block until it passes |
| `expect(fn).toThrow()` | Function throws an error |
| `await expect(promise).rejects.toThrow()` | Async call throws an error |
| `expect(x, "message").toBe(y)` | Shows your message if it fails |
| `toBeInstanceOf(Class)` | Value was made from this class |

## Test structure

| Code | What it does |
|---|---|
| `test.describe` | Groups tests |
| `test.beforeEach` / `test.afterEach` | Runs before / after every test (here: delete test data) |
| `test.beforeAll` / `test.afterAll` | Runs once before / after a group |
| `test.step` | Names a part of a test in the report |
| `test.use({ baseURL, extraHTTPHeaders })` | Settings for the file |
| `test.fail()` | "This test should fail", used for known bugs |
| `playwright.request.newContext()` | A separate API client with its own headers |
| `page.route()` + `route.fulfill()` | Gives the page a fake API reply |

## Status codes in these tests

| Code | Meaning |
|---|---|
| 200 | Worked |
| 400 | Bad request |
| 401 | Not logged in |
| 404 | Not found |
| 405 | Method not allowed (petstore.json also uses it for "invalid input") |
| 406 | Cannot reply in the format you asked for |
| 415 | Body format not supported |
| 500 | Server crashed |

## Known bugs in the Petstore server

The server does not always do what `petstore.json` says. Those tests check the **documented**
result and are marked `test.fail()`, so they show as passed while the bug exists. If the server
is fixed, the test shows "Expected to fail, but passed": then remove `test.fail()`.

Be careful: `test.fail()` accepts *any* failure, including no internet.

| Request | Should be | Really is |
|---|---|---|
| Login with a wrong password, or with none | 400 | 200 |
| Inventory without `api_key` | 401 (not listed in the file, but it requires a key) | 200 |
| Create a pet without a name, or with a wrong status | 405 | 200 |
| Create a pet with a text ID | 405 | 500 |
| Update a pet or user that does not exist | 404 | 200 (creates it) |
| `findByStatus` with a wrong or missing status | 400 | 200 |
| `findByTags` without tags | 400 | 200 |
| Text ID for pet (GET, DELETE) or order (GET, DELETE), negative order ID (DELETE) | 400 | 404 |
| Order with text as quantity | 400 | 500 |
| `createWithArray` / `createWithList` with one object | 4xx (not in the file) | 500 |

## Good to know

- The server is public. Other people change its data, and it can be slow or down. Run a failed test again before looking for a bug.
- Every test makes its own data with a unique ID, so tests can run at the same time.
- Never send real personal data or passwords to it.

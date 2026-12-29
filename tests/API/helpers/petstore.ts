import { APIRequestContext, APIResponse, expect } from "@playwright/test";

/*
 * Shared code for all Petstore API tests: settings, types, test data and small helpers.
 */

// The "/" at the end matters: with it, request.get("pet/1") becomes .../v2/pet/1
export const BASE_URL = "https://petstore.swagger.io/v2/";

// Sent with every request by the spec files, through test.use({ extraHTTPHeaders })
export const DEFAULT_HEADERS = {
  Accept: "application/json",
  api_key: "special-key",
};

// ───────────── Types (copied from "definitions" in petstore.json) ─────────────
export interface Pet {
  id: number;
  category?: { id: number; name: string };
  name: string;
  photoUrls: string[];
  tags?: { id: number; name: string }[];
  status?: "available" | "pending" | "sold";
}

export interface Order {
  id: number;
  petId: number;
  quantity: number;
  shipDate: string;
  status: "placed" | "approved" | "delivered";
  complete: boolean;
}

export interface User {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
  userStatus: number;
}

// ───────────── Test data ─────────────
// The server is public and shared, so every test uses its own random ID.
export function uniqueId(): number {
  return Date.now() * 1000 + Math.floor(Math.random() * 1000);
}

// "overrides" lets a test change only the fields it cares about: buildPet({ status: "sold" })
export function buildPet(overrides: Partial<Pet> = {}): Pet {
  const id = uniqueId();
  return {
    id,
    category: { id: 1, name: "Dogs" },
    name: `doggie-${id}`,
    photoUrls: ["https://example.com/dog.png"],
    tags: [{ id: 1, name: "friendly" }],
    status: "available",
    ...overrides,
  };
}

export function buildOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: uniqueId(),
    petId: 1,
    quantity: 2,
    shipDate: "2030-01-15T10:00:00.000Z",
    status: "placed",
    complete: true,
    ...overrides,
  };
}

export function buildUser(overrides: Partial<User> = {}): User {
  const id = uniqueId();
  return {
    id,
    username: `pw_user_${id}`,
    firstName: "Test",
    lastName: "User",
    email: `pw_user_${id}@example.com`,
    password: "Secret123",
    phone: "1234567890",
    userStatus: 1,
    ...overrides,
  };
}

// ───────────── Helpers ─────────────
// A change can take a moment to show up on this server, so keep sending the GET
// until the expected status comes back (or 15 seconds pass).
export async function getUntilStatus(
  request: APIRequestContext,
  url: string,
  status: number,
): Promise<APIResponse> {
  let response!: APIResponse;
  await expect(async () => {
    response = await request.get(url);
    expect(response.status()).toBe(status);
  }).toPass({ timeout: 15_000 });
  return response;
}

// Checks that an object has the shape of a Pet: right fields, right types.
export function expectPetShape(pet: unknown) {
  expect(pet).toMatchObject({
    id: expect.any(Number),
    name: expect.any(String),
    photoUrls: expect.any(Array),
  });
}

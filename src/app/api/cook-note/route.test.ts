import { createCookNote, deleteCookNote, listCookNotes, updateCookNote } from "@/lib/cookNotes/cookNotes";
import { NotFoundError } from "@/lib/errors";
import { getSessionUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { DELETE, PATCH } from "./[id]/route";
import { GET, POST } from "./route";

jest.mock("next/server", () => ({
  NextRequest: jest.fn(),
  NextResponse: {
    json: jest.fn((data, init) => ({ json: async () => data, status: init?.status || 200 })),
  },
}));
jest.mock("@/lib/session", () => ({ getSessionUserId: jest.fn() }));
jest.mock("@/lib/cookNotes/cookNotes", () => ({
  createCookNote: jest.fn(async () => ({ id: "n1" })),
  listCookNotes: jest.fn(async () => []),
  updateCookNote: jest.fn(),
  deleteCookNote: jest.fn(),
}));

const req = (body?: unknown, url = "http://x/api/cook-note") =>
  ({ url, json: async () => body }) as unknown as NextRequest;
const ctx = { params: Promise.resolve({ id: "n1" }) };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSessionUserId).mockResolvedValue("u1");
});

it("saves a note for the session user, never one named in the body", async () => {
  const res = await POST(req({ userId: "evil", dish: "Laksa", tags: ["too salty"], text: "" }));

  expect(res.status).toBe(200);
  expect(createCookNote).toHaveBeenCalledWith("u1", { dish: "Laksa", tags: ["too salty"], text: "" });
});

it.each([
  ["empty", { dish: "Laksa", tags: [], text: "  " }],
  ["unknown tag", { dish: "Laksa", tags: ["10/10"], text: "" }],
  ["no dish", { tags: ["burned"], text: "" }],
])("rejects a %s note", async (_label, body) => {
  const res = await POST(req(body));

  expect(res.status).toBe(400);
  expect(createCookNote).not.toHaveBeenCalled();
});

it("lists the session user's notes for a dish", async () => {
  await GET(req(undefined, "http://x/api/cook-note?dish=Laksa&recipeId=r1"));

  expect(listCookNotes).toHaveBeenCalledWith("u1", { dish: "Laksa", recipeId: "r1" });
});

it("edits and deletes as the session user", async () => {
  await PATCH(req({ tags: [], text: "less salt" }), ctx);
  await DELETE(req(), ctx);

  expect(updateCookNote).toHaveBeenCalledWith("u1", "n1", { tags: [], text: "less salt" });
  expect(deleteCookNote).toHaveBeenCalledWith("u1", "n1");
});

it("404s on someone else's note", async () => {
  jest.mocked(deleteCookNote).mockRejectedValueOnce(new NotFoundError("Cook note"));

  expect((await DELETE(req(), ctx)).status).toBe(404);
});

it("401s without a session", async () => {
  jest.mocked(getSessionUserId).mockResolvedValue(null as never);

  expect((await POST(req({ dish: "Laksa", tags: ["burned"], text: "" }))).status).toBe(401);
  expect(createCookNote).not.toHaveBeenCalled();
});

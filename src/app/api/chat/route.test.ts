import { captureMentionedInventory } from "@/lib/chat/captureInventory";
import { TEST_PHOTO } from "@/lib/messages/photo.fixture";
import {
  addInventoryItem,
  getInventory,
  removeInventoryItem,
} from "@/lib/inventory/Inventory";
import { getMessages, getMessagePhotos } from "@/lib/messages/messages";
import { getSessionUserId } from "@/lib/session";
import { openai } from "@ai-sdk/openai";
import {
  convertToModelMessages,
  stepCountIs,
  streamText,
  validateUIMessages,
} from "ai";
import { NextRequest } from "next/server";
import { POST } from "./route";

// Mock all external dependencies
jest.mock("@/lib/chat/captureInventory", () => ({
  captureMentionedInventory: jest.fn(async () => []),
}));

jest.mock("@/lib/inventory/Inventory", () => ({
  addInventoryItem: jest.fn(),
  getInventory: jest.fn(),
  removeInventoryItem: jest.fn(),
}));

jest.mock("@/lib/messages/messages", () => ({
  getMessages: jest.fn(),
  getMessagePhotos: jest.fn(),
}));

jest.mock("@/lib/session", () => ({ getSessionUserId: jest.fn() }));

jest.mock("@/lib/ai/withBackup", () => ({ withBackup: (model: unknown) => model }));
jest.mock("@ai-sdk/openai", () => ({
  openai: jest.fn(),
}));

jest.mock("ai", () => ({
  convertToModelMessages: jest.fn(),
  stepCountIs: jest.fn(),
  streamText: jest.fn(),
  validateUIMessages: jest.fn(),
  // Run the execute callback immediately with a no-op writer so streamText
  // still gets called, then hand back a sentinel the route response uses.
  createUIMessageStream: jest.fn(
    ({ execute }: { execute: (arg: { writer: unknown }) => void }) => {
      execute({ writer: { write: jest.fn(), merge: jest.fn() } });
      return "mock-ui-stream";
    }
  ),
  createUIMessageStreamResponse: jest.fn(() => "mock-stream-response"),
}));

jest.mock("./constants", () => ({
  CHAT_SYSTEM_PROMPT: "Test system prompt",
}));

// Mock Next.js server components. NextResponse.json lets the auth/validation
// guards (unauthorized, conversationId-missing) return real status objects;
// thrown errors still fall through to chatErrorResponse's `new Response`.
jest.mock("next/server", () => ({
  NextRequest: jest.fn(),
  NextResponse: {
    json: jest.fn((data, init) => ({
      json: async () => data,
      status: init?.status || 200,
    })),
  },
}));

const mockedAddInventoryItem = jest.mocked(addInventoryItem);
const mockedGetInventory = jest.mocked(getInventory);
const mockedRemoveInventoryItem = jest.mocked(removeInventoryItem);
const mockedGetMessages = jest.mocked(getMessages);
const mockedGetMessagePhotos = jest.mocked(getMessagePhotos);
const mockedGetSessionUserId = jest.mocked(getSessionUserId);
const mockedOpenai = jest.mocked(openai);
const mockedConvertToModelMessages = jest.mocked(convertToModelMessages);
const mockedStepCountIs = jest.mocked(stepCountIs);
const mockedStreamText = jest.mocked(streamText);
const mockedValidateUIMessages = jest.mocked(validateUIMessages);

// Helper to create mock NextRequest
const createMockRequest = (body: unknown) => {
  return {
    body: new ReadableStream({ start(controller) { controller.enqueue(Buffer.from(JSON.stringify(body))); controller.close(); } }),
  } as NextRequest;
};

describe("Chat API Route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Mock console.error to avoid noise in tests
    jest.spyOn(console, "error").mockImplementation(() => {});

    mockedGetSessionUserId.mockResolvedValue("user-123");
    mockedGetMessagePhotos.mockResolvedValue([]);
    mockedGetInventory.mockResolvedValue({
      kitchenwareInventory: [],
      ingredientInventory: [],
    });

    // Setup default mocks
    mockedOpenai.mockReturnValue(
      "mock-model" as unknown as ReturnType<typeof openai>
    );
    mockedStepCountIs.mockReturnValue(
      "mock-step-count" as unknown as ReturnType<typeof stepCountIs>
    );
    mockedConvertToModelMessages.mockReturnValue(
      "mock-converted-messages" as unknown as ReturnType<
        typeof convertToModelMessages
      >
    );
    mockedValidateUIMessages.mockResolvedValue(
      "mock-validated-messages" as unknown as Awaited<
        ReturnType<typeof validateUIMessages>
      >
    );
    mockedStreamText.mockReturnValue({
      toUIMessageStream: jest.fn().mockReturnValue("mock-model-stream"),
    } as unknown as ReturnType<typeof streamText>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("POST /api/chat", () => {
    it("rejects more than the current user turn", async () => {
      const turn = { id: "photo", role: "user", parts: [{ type: "file", mediaType: "image/jpeg", url: TEST_PHOTO }] };
      const response = await POST(createMockRequest({ conversationId: "conv-123", messages: [turn, { ...turn, id: "other" }] }));
      expect(response.status).toBe(400);
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("rejects a request over 1 MB before loading history or calling the model", async () => {
      const response = await POST(createMockRequest({ conversationId: "conv-123", messages: [{ id: "big", role: "user", parts: [{ type: "text", text: "🍳".repeat(270000) }] }] }));
      expect(response.status).toBe(413);
      expect(mockedGetMessages).not.toHaveBeenCalled();
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it.each([
      [{ type: "file", mediaType: "image/jpeg", url: "https://example.com/photo.jpg" }],
      [{ type: "file", mediaType: "image/svg+xml", url: "data:image/svg+xml;base64,PHN2Zz4=" }],
      Array(2).fill({ type: "file", mediaType: "image/jpeg", url: TEST_PHOTO }),
    ])("rejects unsupported attachments before calling the model", async (...parts) => {
      const response = await POST(createMockRequest({ conversationId: "conv-123", messages: [{ id: "photo", role: "user", parts }] }));
      expect(response.status).toBe(400);
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("should process chat request with basic messages", async () => {
      const mockPreviousMessages = [
        {
          id: "msg-1",
          role: "user",
          content: "Hello",
          userId: "user-123",
          conversationId: "conv-123",
          photo: null,
          createdAt: new Date("2024-01-01T10:00:00.000Z"),
        },
        {
          id: "msg-2",
          role: "assistant",
          content: "Hi there!",
          userId: "user-123",
          conversationId: "conv-123",
          photo: null,
          createdAt: new Date("2024-01-01T10:01:00.000Z"),
        },
      ];

      mockedGetMessages.mockResolvedValue(mockPreviousMessages);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-3",
            role: "user",
            parts: [{ type: "text", text: "What can I cook?" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      const response = await POST(request);

      expect(response).toBe("mock-stream-response");
      expect(mockedOpenai).toHaveBeenCalledWith("gpt-6-luna");
      // Effort is the axis that actually moves routing behaviour, so it gets
      // the same canary treatment as the model — pinned by literal, not by
      // importing EFFORT_AGENTIC (which would pass for any value). At "none"
      // the Mode 5 checklist gate stops firing entirely.
      expect(mockedStreamText.mock.calls[0][0].providerOptions).toEqual({
        openai: { reasoningEffort: "low" },
        google: { thinkingConfig: { thinkingLevel: "low" } },
      });
      expect(mockedGetMessages).toHaveBeenCalledWith("conv-123", "user-123");
      expect(mockedValidateUIMessages).toHaveBeenCalled();
      expect(mockedStreamText).toHaveBeenCalled();
    });

    it("should handle empty previous messages", async () => {
      mockedGetMessages.mockResolvedValue([]);

      const requestBody = {
        userId: "user-456",
        conversationId: "conv-456",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "First message" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      const response = await POST(request);

      expect(response).toBe("mock-stream-response");
      expect(mockedGetMessages).toHaveBeenCalledWith("conv-456", "user-123");
      expect(mockedValidateUIMessages).toHaveBeenCalledWith({
        messages: requestBody.messages,
      });
    });

    it("should limit context window to 15 messages", async () => {
      // Create 20 previous messages (more than CONTEXT_WINDOW)
      const mockPreviousMessages = Array.from({ length: 20 }, (_, i) => ({
        id: `msg-${i}`,
        role: i % 2 === 0 ? "user" : "assistant",
        content: `Message ${i}`,
        userId: "user-123",
        conversationId: "conv-123",
        photo: null,
        createdAt: new Date("2024-01-01T10:00:00.000Z"),
      }));

      mockedGetMessages.mockResolvedValue(mockPreviousMessages);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-new",
            role: "user",
            parts: [{ type: "text", text: "New message" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      await POST(request);

      // Verify that validateUIMessages was called with limited messages
      const validateCall = mockedValidateUIMessages.mock.calls[0][0];
      // Should have 15 (context window) - 1 (sliced) + 1 (new message) = 15 messages
      expect(validateCall.messages).toHaveLength(15);
    });

    it("should convert previous messages to UI message format", async () => {
      const mockPreviousMessages = [
        {
          id: "msg-1",
          role: "user",
          content: "Test message",
          userId: "user-123",
          conversationId: "conv-123",
          photo: null,
          createdAt: new Date("2024-01-01T10:00:00.000Z"),
        },
        {
          id: "msg-2",
          role: "assistant",
          content: "Test response",
          userId: "user-123",
          conversationId: "conv-123",
          photo: null,
          createdAt: new Date("2024-01-01T10:01:00.000Z"),
        },
      ];

      mockedGetMessages.mockResolvedValue(mockPreviousMessages);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-3",
            role: "user",
            parts: [{ type: "text", text: "New message" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      await POST(request);

      const validateCall = mockedValidateUIMessages.mock.calls[0][0] as {
        messages: unknown[];
      };
      // Preserve both saved turns when the current user turn is not saved yet.
      expect(validateCall.messages).toHaveLength(3);
      expect(validateCall.messages[0]).toEqual({
        id: "msg-1",
        role: "user",
        parts: [
          {
            type: "text",
            text: "Test message",
          },
        ],
      });
    });

    it("should configure streamText with correct parameters", async () => {
      mockedGetMessages.mockResolvedValue([]);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "Test" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      await POST(request);

      const streamTextCall = mockedStreamText.mock.calls[0][0];
      expect(streamTextCall.model).toBe("mock-model");
      expect(streamTextCall.messages).toBe("mock-converted-messages");
      expect(streamTextCall.system).toBe("Test system prompt");
      expect(streamTextCall.stopWhen).toEqual(["mock-step-count"]);
      expect(streamTextCall.tools).toBeDefined();
    });

    it("puts the user's kitchen notes in the system prompt", async () => {
      mockedGetMessages.mockResolvedValue([]);
      mockedGetInventory.mockResolvedValue({
        kitchenwareInventory: [
          { name: "Induction hob", note: "Runs hot", lastUpdated: new Date() },
        ],
        ingredientInventory: [],
      } as unknown as Awaited<ReturnType<typeof getInventory>>);

      await POST(
        createMockRequest({
          conversationId: "conv-123",
          messages: [
            { id: "m", role: "user", parts: [{ type: "text", text: "Test" }] },
          ],
        }),
      );

      expect(mockedGetInventory).toHaveBeenCalledWith("user-123");
      const { system } = mockedStreamText.mock.calls[0][0];
      expect(system).toMatch(/^Test system prompt/);
      expect(system).toContain("- Induction hob: Runs hot");
    });

    it("still allows a kitchen note for an item captured this turn", async () => {
      mockedGetMessages.mockResolvedValue([]);
      jest
        .mocked(captureMentionedInventory)
        .mockResolvedValueOnce([{ name: "induction hob", type: "kitchenware" }]);

      await POST(
        createMockRequest({
          conversationId: "conv-123",
          messages: [
            { id: "m", role: "user", parts: [{ type: "text", text: "Test" }] },
          ],
        }),
      );

      expect(mockedStreamText.mock.calls[0][0].system).toContain(
        "except to save a kitchen note",
      );
    });

    it("should include all required tools", async () => {
      mockedGetMessages.mockResolvedValue([]);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "Test" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      await POST(request);

      const streamTextCall = mockedStreamText.mock.calls[0][0];
      expect(streamTextCall.tools).toHaveProperty("addInventoryItem");
      expect(streamTextCall.tools).toHaveProperty("getInventory");
      expect(streamTextCall.tools).toHaveProperty("removeInventoryItem");
    });

    it("should handle database errors from getMessages", async () => {
      mockedGetMessages.mockRejectedValue(new Error("Database error"));

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "Test" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);

      const response = await POST(request);
      expect(response.status).toBe(500);
      expect(mockedGetMessages).toHaveBeenCalledWith("conv-123", "user-123");
    });

    it("should handle validation errors", async () => {
      mockedGetMessages.mockResolvedValue([]);
      mockedValidateUIMessages.mockRejectedValue(new Error("Validation error"));

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "Test" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);

      const response = await POST(request);
      expect(response.status).toBe(500);
    });

    it("should handle malformed request body", async () => {
      // A body that fails to parse throws → chatErrorResponse → 500.
      const request = {
        body: new ReadableStream({ start(controller) { controller.error(new SyntaxError("Unexpected token")); } }),
      } as unknown as NextRequest;

      const response = await POST(request);
      expect(response.status).toBe(500);
    });

    it("should return 401 when unauthenticated", async () => {
      mockedGetSessionUserId.mockResolvedValue(null);

      const request = createMockRequest({
        conversationId: "conv-123",
        messages: [
          { id: "msg-1", role: "user", parts: [{ type: "text", text: "Hi" }] },
        ],
      });

      const response = await POST(request);

      expect(response.status).toBe(401);
      expect(mockedGetMessages).not.toHaveBeenCalled();
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("returns 400 when messages array exceeds 100 items", async () => {
      const request = createMockRequest({
        conversationId: "conv-123",
        messages: Array.from({ length: 101 }, (_, i) => ({
          id: `msg-${i}`,
          role: "user",
          parts: [{ type: "text", text: "hi" }],
        })),
      });

      const response = await POST(request);
      expect(response.status).toBe(400);
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("returns 400 when conversationId exceeds 100 characters", async () => {
      const request = createMockRequest({
        conversationId: "x".repeat(101),
        messages: [{ id: "msg-1", role: "user", parts: [{ type: "text", text: "hi" }] }],
      });

      const response = await POST(request);
      expect(response.status).toBe(400);
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("returns 400 when conversationId is missing", async () => {
      const request = createMockRequest({
        messages: [{ id: "msg-1", role: "user", parts: [{ type: "text", text: "hi" }] }],
      });

      const response = await POST(request);
      expect(response.status).toBe(400);
      expect(mockedStreamText).not.toHaveBeenCalled();
    });

    it("loads history for the session user, ignoring any body userId", async () => {
      mockedGetMessages.mockResolvedValue([]);

      const request = createMockRequest({
        userId: "victim-999",
        conversationId: "conv-123",
        messages: [
          { id: "msg-1", role: "user", parts: [{ type: "text", text: "Hi" }] },
        ],
      });

      await POST(request);

      expect(mockedGetMessages).toHaveBeenCalledTimes(1);
      expect(mockedGetMessages).toHaveBeenCalledWith("conv-123", "user-123");
    });
  });

  describe("Tool Execution", () => {
    let toolExecutions: Record<
      string,
      {
        description: string;
        inputSchema: unknown;
        execute: (...args: unknown[]) => unknown;
      }
    >;

    beforeEach(async () => {
      mockedGetMessages.mockResolvedValue([]);

      const requestBody = {
        userId: "user-123",
        conversationId: "conv-123",
        messages: [
          {
            id: "msg-1",
            role: "user",
            parts: [{ type: "text", text: "Test" }],
          },
        ],
      };

      const request = createMockRequest(requestBody);
      await POST(request);

      toolExecutions = mockedStreamText.mock.calls[0][0].tools as Record<
        string,
        {
          description: string;
          inputSchema: unknown;
          execute: (...args: unknown[]) => unknown;
        }
      >;
    });

    describe("addInventoryItem tool", () => {
      it("should have correct configuration", () => {
        const tool = toolExecutions.addInventoryItem;
        expect(tool.description).toContain("Add items to the user's inventory");
        expect(tool.inputSchema).toBeDefined();
        expect(tool.execute).toBeDefined();
      });

      it("should execute addInventoryItem correctly", async () => {
        mockedAddInventoryItem.mockResolvedValue(undefined);

        const items = [{ name: "eggs", type: "ingredient" }];
        const result = await toolExecutions.addInventoryItem.execute({ items });

        expect(mockedAddInventoryItem).toHaveBeenCalledWith(items, "user-123");
        expect(result).toEqual({ content: "Item added to inventory" });
      });

      it("should handle addInventoryItem errors", async () => {
        mockedAddInventoryItem.mockRejectedValue(new Error("Database error"));

        const items = [{ name: "eggs", type: "ingredient" }];

        await expect(
          toolExecutions.addInventoryItem.execute({ items })
        ).rejects.toThrow("Database error");
      });
    });

    describe("getInventory tool", () => {
      it("should have correct configuration", () => {
        const tool = toolExecutions.getInventory;
        expect(tool.description).toContain(
          "Check what ingredients and kitchenware"
        );
        expect(tool.inputSchema).toBeDefined();
        expect(tool.execute).toBeDefined();
      });

      it("should execute getInventory correctly", async () => {
        const mockInventory = {
          ingredientInventory: [
            {
              id: "1",
              name: "eggs",
              canonicalKey: "egg",
              type: "ingredient",
              userId: "user-123",
              quantity: 6,
              unit: "pieces",
              category: null,
              note: null,
              dateAdded: new Date("2024-01-01T10:00:00.000Z"),
              lastUpdated: new Date("2024-01-01T10:00:00.000Z"),
            },
            {
              id: "2",
              name: "flour",
              canonicalKey: "flour",
              type: "ingredient",
              userId: "user-123",
              quantity: 1,
              unit: "kg",
              category: null,
              note: null,
              dateAdded: new Date("2024-01-01T10:00:00.000Z"),
              lastUpdated: new Date("2024-01-01T10:00:00.000Z"),
            },
          ],
          kitchenwareInventory: [
            {
              id: "3",
              name: "pan",
              canonicalKey: "pan",
              type: "kitchenware",
              userId: "user-123",
              quantity: null,
              unit: null,
              category: null,
              note: null,
              dateAdded: new Date("2024-01-01T10:00:00.000Z"),
              lastUpdated: new Date("2024-01-01T10:00:00.000Z"),
            },
          ],
        };

        mockedGetInventory.mockResolvedValue(mockInventory);

        const result = await toolExecutions.getInventory.execute({});

        expect(mockedGetInventory).toHaveBeenCalledWith("user-123");
        expect(result).toEqual({
          content: "Current inventory: 2 ingredients, 1 kitchenware items",
          inventory: mockInventory,
        });
      });

      it("should handle empty inventory", async () => {
        const emptyInventory = {
          ingredientInventory: [],
          kitchenwareInventory: [],
        };

        mockedGetInventory.mockResolvedValue(emptyInventory);

        const result = await toolExecutions.getInventory.execute({});

        expect(result).toEqual({
          content: "Current inventory: 0 ingredients, 0 kitchenware items",
          inventory: emptyInventory,
        });
      });

      it("should handle getInventory errors", async () => {
        mockedGetInventory.mockRejectedValue(new Error("Database error"));

        await expect(toolExecutions.getInventory.execute({})).rejects.toThrow(
          "Database error"
        );
      });
    });

    describe("removeInventoryItem tool", () => {
      it("should have correct configuration", () => {
        const tool = toolExecutions.removeInventoryItem;
        expect(tool.description).toContain("Remove items from inventory");
        expect(tool.inputSchema).toBeDefined();
        expect(tool.execute).toBeDefined();
      });

      it("should execute removeInventoryItem correctly", async () => {
        mockedRemoveInventoryItem.mockResolvedValue(undefined);

        const itemNames = ["eggs", "flour"];
        const result = await toolExecutions.removeInventoryItem.execute({
          itemNames,
        });

        expect(mockedRemoveInventoryItem).toHaveBeenCalledWith(
          itemNames,
          "user-123"
        );
        expect(result).toEqual({ content: "Items removed from inventory" });
      });

      it("should handle removeInventoryItem errors", async () => {
        mockedRemoveInventoryItem.mockRejectedValue(
          new Error("Database error")
        );

        const itemNames = ["eggs"];

        await expect(
          toolExecutions.removeInventoryItem.execute({ itemNames })
        ).rejects.toThrow("Database error");
      });
    });
  });
});

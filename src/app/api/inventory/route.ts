import {
  addInventoryItem,
  getInventory,
  removeInventoryItem,
  setKitchenNote,
} from "@/lib/inventory/Inventory";
import {
  AddInventoryItemSchemaObj,
  KitchenNoteSchema,
  RemoveInventoryItemSchemaObj,
} from "@/lib/inventory/schemas";
import { withAuth } from "@/lib/withAuth";
import { normalizeRecipeItems } from "@/lib/inventory/normalizeRecipeItems";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const AddInventoryRequestSchema = AddInventoryItemSchemaObj.extend({
  source: z.literal("recipe").optional(),
});

async function readJson(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

export const GET = withAuth(async (_req, { userId }) => {
  try {
    const inventory = await getInventory(userId);
    return NextResponse.json(inventory, {
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch (error) {
    console.error("Failed to fetch inventory", error);
    return NextResponse.json(
      { error: "Failed to fetch inventory" },
      { status: 500 }
    );
  }
});

export const POST = withAuth(async (req: NextRequest, { userId }) => {
  try {
    const payload = await readJson(req);
    if (!payload) return badRequest("Invalid inventory payload");

    // `userId` in the body (if any) is ignored — z.object strips unknown keys.
    const parsed = AddInventoryRequestSchema.safeParse(payload);
    if (!parsed.success) return badRequest("Invalid inventory payload");

    const items = parsed.data.source === "recipe"
      ? await normalizeRecipeItems(parsed.data.items)
      : parsed.data.items;
    if (parsed.data.source === "recipe") {
      await addInventoryItem(items, userId, { preserveUnspecifiedFields: true });
    } else {
      await addInventoryItem(items, userId);
    }
    return NextResponse.json({ success: true, message: "Inventory updated" });
  } catch (error) {
    console.error("Failed to update inventory", error);
    return NextResponse.json(
      { error: "Failed to update inventory" },
      { status: 500 }
    );
  }
});

export const PATCH = withAuth(async (req: NextRequest, { userId }) => {
  try {
    const parsed = KitchenNoteSchema.safeParse(await readJson(req));
    if (!parsed.success) return badRequest("Invalid kitchen note");

    const { itemId, note } = parsed.data;
    if (!(await setKitchenNote(itemId, note, userId))) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to save kitchen note", error);
    return NextResponse.json(
      { error: "Failed to save kitchen note" },
      { status: 500 }
    );
  }
});

export const DELETE = withAuth(async (req: NextRequest, { userId }) => {
  try {
    const payload = await readJson(req);
    if (!payload) return badRequest("Invalid inventory payload");

    const parsed = RemoveInventoryItemSchemaObj.safeParse(payload);
    if (!parsed.success) return badRequest("Invalid inventory payload");

    await removeInventoryItem(parsed.data.itemNames, userId);
    return NextResponse.json({ success: true, message: "Inventory updated" });
  } catch (error) {
    console.error("Failed to update inventory", error);
    return NextResponse.json(
      { error: "Failed to update inventory" },
      { status: 500 }
    );
  }
});

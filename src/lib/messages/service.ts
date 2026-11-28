import { desc, eq } from "drizzle-orm";

import { getDb } from "@/db/client";
import { clients, conversations, messages, projects, users } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import type { AuthUser } from "@/lib/auth/session";
import { ApiError } from "@/lib/http";

export async function listConversationsInternal() {
  const db = await getDb();
  const rows = await db
    .select({
      conversation: conversations,
      clientName: clients.name,
      projectName: projects.name,
    })
    .from(conversations)
    .leftJoin(clients, eq(clients.id, conversations.clientId))
    .leftJoin(projects, eq(projects.id, conversations.projectId))
    .orderBy(desc(conversations.updatedAt));

  const allMessages = await db
    .select({
      conversationId: messages.conversationId,
      body: messages.body,
      senderRole: messages.senderRole,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .orderBy(desc(messages.createdAt));

  const lastByConversation = new Map<string, (typeof allMessages)[number]>();
  for (const message of allMessages) {
    if (!lastByConversation.has(message.conversationId)) {
      lastByConversation.set(message.conversationId, message);
    }
  }

  return rows.map((row) => ({
    ...row,
    lastMessage: lastByConversation.get(row.conversation.id) ?? null,
  }));
}

export async function getConversationInternal(conversationId: string) {
  const db = await getDb();
  const [row] = await db
    .select({
      conversation: conversations,
      clientName: clients.name,
      projectName: projects.name,
    })
    .from(conversations)
    .leftJoin(clients, eq(clients.id, conversations.clientId))
    .leftJoin(projects, eq(projects.id, conversations.projectId))
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!row) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");

  const rows = await db
    .select({
      message: messages,
      senderName: users.name,
    })
    .from(messages)
    .leftJoin(users, eq(users.id, messages.senderId))
    .where(eq(messages.conversationId, conversationId))
    .orderBy(messages.createdAt);

  return { ...row, messages: rows };
}

export async function addInternalMessage(
  conversationId: string,
  body: string,
  actor: Pick<AuthUser, "id" | "role">,
) {
  const db = await getDb();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  if (!conversation) {
    throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found.");
  }

  const [created] = await db
    .insert(messages)
    .values({
      conversationId,
      senderRole: "nexa",
      senderId: actor.id,
      body,
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));

  await recordAudit({
    actor,
    action: "conversation.reply",
    entityType: "conversation",
    entityId: conversationId,
    metadata: { clientId: conversation.clientId },
  });

  return created;
}

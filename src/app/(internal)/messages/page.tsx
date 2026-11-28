import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
} from "@/components/ui/card";
import { formatRelative } from "@/lib/format";
import { listConversationsInternal } from "@/lib/messages/service";

export const dynamic = "force-dynamic";

export default async function MessagesPage() {
  const rows = await listConversationsInternal();

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Client messages"
        description="Conversations started in the client portal. Replies are visible to the client who owns the thread."
      />

      <Card className="mt-6">
        <CardHeader title="Conversations" description={`${rows.length} total`} />
        {rows.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No conversations"
              description="Client portal conversations will appear here."
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {rows.map(({ conversation, clientName, projectName, lastMessage }) => (
              <li key={conversation.id}>
                <Link
                  href={`/messages/${conversation.id}`}
                  className="block rounded-lg border border-zinc-800 bg-[#0d0d10] p-4 transition hover:border-zinc-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-zinc-200">
                      {conversation.subject}
                    </p>
                    <Badge tone={conversation.status === "open" ? "blue" : "neutral"}>
                      {conversation.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">
                    {clientName ?? "Unknown client"}
                    {projectName ? ` · ${projectName}` : ""}
                  </p>
                  {lastMessage && (
                    <p className="mt-1 truncate text-sm text-zinc-500">
                      {lastMessage.senderRole === "client" ? "Client: " : "Nexa: "}
                      {lastMessage.body}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-zinc-600">
                    {formatRelative(lastMessage?.createdAt ?? conversation.updatedAt)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

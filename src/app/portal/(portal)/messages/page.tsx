import Link from "next/link";

import { ApiForm } from "@/components/ui/api-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
} from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatRelative } from "@/lib/format";
import { getPortalConversations, getPortalOverview } from "@/lib/portal/service";

export const dynamic = "force-dynamic";

export default async function PortalMessagesPage() {
  const user = await requireClientUser();
  const [conversations, overview] = await Promise.all([
    getPortalConversations(user.clientId),
    getPortalOverview(user.clientId),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Messages"
        title="Conversations"
        description="Direct messages with the Nexa Labs team. Only your account can read these threads."
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader title="Your conversations" />
          {conversations.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No conversations"
                description="Start a conversation with the form on the right."
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {conversations.map(({ conversation, lastMessage }) => (
                <li key={conversation.id}>
                  <Link
                    href={`/portal/messages/${conversation.id}`}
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
                    {lastMessage && (
                      <p className="mt-1 truncate text-sm text-zinc-500">
                        {lastMessage.senderRole === "client" ? "You: " : "Nexa: "}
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

        <Card>
          <CardHeader title="Start a conversation" />
          <ApiForm
            action="/api/portal/messages"
            submitLabel="Send message"
            successMessage="Conversation started."
            redirectTo="/portal/messages"
            className="mt-4"
          >
            <Field label="Subject">
              <input name="subject" required minLength={3} className={inputClass} />
            </Field>
            <Field label="Related project (optional)">
              <select name="projectId" className={inputClass} defaultValue="">
                <option value="">No project</option>
                {overview.projects.map(({ project }) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Message">
              <textarea
                name="body"
                required
                minLength={1}
                rows={6}
                className={inputClass}
              />
            </Field>
          </ApiForm>
        </Card>
      </div>
    </div>
  );
}

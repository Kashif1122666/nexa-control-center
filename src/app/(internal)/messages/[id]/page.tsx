import Link from "next/link";
import { notFound } from "next/navigation";

import { ApiForm } from "@/components/ui/api-form";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, Field, inputClass, PageHeader } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { getConversationInternal } from "@/lib/messages/service";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;
  const data = await getConversationInternal(id).catch(() => null);
  if (!data) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Conversation"
        title={data.conversation.subject}
        description={`${data.clientName ?? "Unknown client"}${
          data.projectName ? ` · ${data.projectName}` : ""
        }`}
        actions={
          <Link href="/messages" className={buttonClass("secondary")}>
            All messages
          </Link>
        }
      />

      <Card className="mt-6">
        <CardHeader title="Thread" />
        <ul className="mt-4 space-y-3">
          {data.messages.map(({ message, senderName }) => (
            <li
              key={message.id}
              className={`rounded-lg border p-3 ${
                message.senderRole === "nexa"
                  ? "border-blue-500/20 bg-blue-500/5"
                  : "border-zinc-800 bg-[#0d0d10]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  {message.senderRole === "client" ? "Client" : "Nexa Labs"}
                  {senderName ? ` · ${senderName}` : ""}
                </p>
                <p className="text-[11px] text-zinc-600">
                  {formatDateTime(message.createdAt)}
                </p>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">
                {message.body}
              </p>
            </li>
          ))}
        </ul>

        <ApiForm
          action={`/api/conversations/${data.conversation.id}/messages`}
          submitLabel="Send reply"
          successMessage="Reply sent."
          resetOnSuccess
          className="mt-6 border-t border-zinc-800 pt-5"
        >
          <Field label="Reply to client">
            <textarea name="body" required minLength={1} rows={4} className={inputClass} />
          </Field>
        </ApiForm>
      </Card>
    </div>
  );
}

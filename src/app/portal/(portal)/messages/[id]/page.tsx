import Link from "next/link";
import { notFound } from "next/navigation";

import { ApiForm } from "@/components/ui/api-form";
import { buttonClass } from "@/components/ui/button";
import { Card, CardHeader, Field, inputClass, PageHeader } from "@/components/ui/card";
import { requireClientUser } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { getPortalConversation } from "@/lib/portal/service";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function PortalConversationPage({ params }: Props) {
  const { id } = await params;
  const user = await requireClientUser();

  const data = await getPortalConversation(user.clientId, id).catch(() => null);
  if (!data) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Conversation"
        title={data.conversation.subject}
        actions={
          <Link href="/portal/messages" className={buttonClass("secondary")}>
            All messages
          </Link>
        }
      />

      <Card className="mt-6">
        <CardHeader title="Thread" />
        <ul className="mt-4 space-y-3">
          {data.messages.map((message) => (
            <li
              key={message.id}
              className={`rounded-lg border p-3 ${
                message.senderRole === "client"
                  ? "border-blue-500/20 bg-blue-500/5"
                  : "border-zinc-800 bg-[#0d0d10]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                  {message.senderRole === "client" ? "You" : "Nexa Labs"}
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
          action={`/api/portal/messages/${data.conversation.id}`}
          submitLabel="Send reply"
          successMessage="Reply sent."
          resetOnSuccess
          className="mt-6 border-t border-zinc-800 pt-5"
        >
          <Field label="Reply">
            <textarea name="body" required minLength={1} rows={4} className={inputClass} />
          </Field>
        </ApiForm>
      </Card>
    </div>
  );
}

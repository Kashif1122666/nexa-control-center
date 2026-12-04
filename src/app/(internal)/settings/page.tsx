import { desc, eq } from "drizzle-orm";

import { ProviderCheckButton } from "@/components/ai/provider-check";
import { ApiButton } from "@/components/ui/api-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getDb, getDatabaseMode } from "@/db/client";
import { auditLogs, notifications, users } from "@/db/schema";
import { resolveDefaultAgentModel } from "@/lib/ai/defaults";
import { getProviderSummaries } from "@/lib/ai/registry";
import { requireInternalUser } from "@/lib/auth/guards";
import { formatDateTime, formatRelative } from "@/lib/format";

export const dynamic = "force-dynamic";

const ENV_CHECKS: Array<{ key: string; label: string; hint: string }> = [
  { key: "DATABASE_URL", label: "PostgreSQL URL", hint: "Use PostgreSQL instead of embedded PGlite." },
  { key: "PGLITE_DATA_DIR", label: "PGlite data dir", hint: "Local embedded database location." },
  { key: "OPENAI_API_KEY", label: "OpenAI key", hint: "Server-side only." },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter key", hint: "Server-side only." },
  { key: "ANTHROPIC_API_KEY", label: "Anthropic key", hint: "Server-side only." },
  { key: "GEMINI_API_KEY", label: "Gemini key", hint: "Server-side only." },
  { key: "OPENAI_COMPATIBLE_BASE_URL", label: "OpenAI-compatible base URL", hint: "For self-hosted or other providers." },
  { key: "ALLOW_SIMULATED_AI", label: "Simulated AI", hint: "Explicitly labelled fake output for development." },
  { key: "INNGEST_EVENT_KEY", label: "Inngest event key", hint: "Enables cron workflow scheduling." },
  { key: "INNGEST_SIGNING_KEY", label: "Inngest signing key", hint: "Verifies Inngest requests." },
];

export default async function SettingsPage() {
  const user = await requireInternalUser();
  const db = await getDb();

  const providers = getProviderSummaries();
  const defaultAgentModel = resolveDefaultAgentModel();

  const userNotifications = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(25);

  const auditRows = await db
    .select({
      log: auditLogs,
      actorName: users.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.actorId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  const unread = userNotifications.filter((notification) => !notification.readAt).length;

  return (
    <div>
      <PageHeader
        eyebrow="Company"
        title="Settings"
        description="Runtime configuration, AI provider status, notifications and the audit log. Secrets are never rendered, only their presence."
      />

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Badge tone={getDatabaseMode() === "postgres" ? "green" : "cyan"}>
          {getDatabaseMode() === "postgres" ? "PostgreSQL" : "Embedded PostgreSQL (PGlite)"}
        </Badge>
        <span>· Signed in as {user.email} ({user.role})</span>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="AI Gateway providers"
            description="A provider is usable only when its credentials are present on the server."
          />
          <p className="mt-3 text-xs text-zinc-500">
            Default for new and unconfigured agents:{" "}
            {defaultAgentModel ? (
              <span className="text-zinc-300">
                {defaultAgentModel.provider}
                {defaultAgentModel.model ? ` / ${defaultAgentModel.model}` : ""}
              </span>
            ) : (
              <span className="text-amber-300/80">
                none — set a provider credential or <code>DEFAULT_AI_PROVIDER</code>
              </span>
            )}
          </p>
          <ul className="mt-4 space-y-3">
            {providers.map((provider) => (
              <li
                key={provider.id}
                className="rounded-lg border border-zinc-800 bg-[#0d0d10] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-zinc-200">{provider.label}</p>
                    <p className="text-xs text-zinc-600">
                      Default model: {provider.defaultModel}
                    </p>
                  </div>
                  <Badge tone={provider.configured ? "green" : "neutral"}>
                    {provider.configured ? "configured" : "not configured"}
                  </Badge>
                </div>
                {provider.missing.length > 0 && (
                  <p className="mt-2 text-xs text-amber-300/80">
                    Missing: {provider.missing.join(", ")}
                  </p>
                )}
                <a
                  href={provider.docs}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-xs text-blue-400 hover:text-blue-300"
                >
                  Provider documentation
                </a>
                {provider.configured && provider.id !== "simulated" && (
                  <ProviderCheckButton
                    provider={provider.id}
                    model={provider.defaultModel}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader
            title="Environment"
            description="Only presence is shown. Values stay on the server."
          />
          <ul className="mt-4 space-y-2">
            {ENV_CHECKS.map((check) => {
              const present = Boolean(process.env[check.key]);
              return (
                <li
                  key={check.key}
                  className="flex items-center justify-between gap-3 border-b border-zinc-800/60 pb-2 text-sm last:border-0"
                >
                  <div>
                    <p className="text-zinc-300">{check.label}</p>
                    <p className="text-xs text-zinc-600">
                      <code>{check.key}</code> · {check.hint}
                    </p>
                  </div>
                  <Badge tone={present ? "green" : "neutral"}>
                    {present ? "set" : "unset"}
                  </Badge>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-xs text-zinc-500">
            Values are read at runtime. Changing them requires a server restart. Never expose
            provider keys through <code>NEXT_PUBLIC_</code> variables.
          </p>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader
            title="Notifications"
            description={`${unread} unread`}
            action={
              unread > 0 ? (
                <ApiButton
                  action="/api/notifications/read-all"
                  label="Mark all read"
                  successMessage="All notifications marked read."
                />
              ) : undefined
            }
          />
          {userNotifications.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No notifications yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {userNotifications.map((notification) => (
                <li
                  key={notification.id}
                  className={`rounded-lg border p-3 ${
                    notification.readAt
                      ? "border-zinc-800 bg-[#0d0d10]"
                      : "border-blue-500/30 bg-blue-500/5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm text-zinc-200">{notification.title}</p>
                      <p className="mt-1 text-xs text-zinc-500">{notification.body}</p>
                      <p className="mt-1 text-[11px] text-zinc-600">
                        {formatRelative(notification.createdAt)}
                      </p>
                    </div>
                    {!notification.readAt && (
                      <ApiButton
                        action={`/api/notifications/${notification.id}/read`}
                        label="Read"
                        variant="ghost"
                        successMessage="Marked read."
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Audit log"
            description="The last 50 recorded actions."
          />
          {auditRows.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No audit entries yet.</p>
          ) : (
            <div className="mt-4">
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Action</Th>
                    <Th>Actor</Th>
                    <Th>Entity</Th>
                    <Th>When</Th>
                  </tr>
                </thead>
                <tbody>
                  {auditRows.map(({ log, actorName }) => (
                    <tr key={log.id}>
                      <Td className="text-zinc-300">{log.action}</Td>
                      <Td className="text-zinc-500">
                        {actorName ?? log.actorRole ?? "system"}
                      </Td>
                      <Td className="text-zinc-500">
                        {log.entityType}
                        {log.entityId ? ` · ${log.entityId.slice(0, 8)}` : ""}
                      </Td>
                      <Td className="text-zinc-600">{formatDateTime(log.createdAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

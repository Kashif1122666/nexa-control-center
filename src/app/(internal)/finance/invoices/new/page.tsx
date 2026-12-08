import Link from "next/link";

import { InvoiceComposer } from "@/components/finance/invoice-composer";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { getDb } from "@/db/client";
import { clients, milestones, projects } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage() {
  const db = await getDb();

  const [clientRows, projectRows, milestoneRows] = await Promise.all([
    db.select({ id: clients.id, name: clients.name }).from(clients).orderBy(clients.name),
    db
      .select({ id: projects.id, name: projects.name, clientId: projects.clientId })
      .from(projects)
      .orderBy(projects.name),
    db
      .select({ id: milestones.id, name: milestones.title, projectId: milestones.projectId })
      .from(milestones)
      .orderBy(milestones.position),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Billing"
        title="New invoice"
        description="Line items, discount and tax are validated and totalled on the server. The invoice can be linked to a project or a single milestone."
        actions={
          <Link href="/finance" className={buttonClass("secondary")}>
            Back to finance
          </Link>
        }
      />

      <div className="mt-6">
        <InvoiceComposer
          clients={clientRows}
          projects={projectRows}
          milestones={milestoneRows}
        />
      </div>
    </div>
  );
}

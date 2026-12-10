import { ApiButton, ApiForm } from "@/components/ui/api-form";
import { StatusBadge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  EmptyState,
  Field,
  inputClass,
  PageHeader,
  TableWrap,
  Td,
  Th,
} from "@/components/ui/card";
import { getFinanceSummary, listRecentExpenses } from "@/lib/finance/service";
import { formatCurrency, formatDate } from "@/lib/format";
import { PROJECT_PAYMENT_STATUS_LABELS } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const [summary, recentExpenses] = await Promise.all([
    getFinanceSummary(),
    listRecentExpenses(12),
  ]);

  const projectOptions = summary.projects.map(({ project }) => ({
    id: project.id,
    name: project.name,
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Business"
        title="Finance"
        description="Simple payment tracking: every project is either paid or not paid. No partial payments, pre-payments or payment gateway."
      />

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Paid projects"
          value={String(summary.paidCount)}
          hint={formatCurrency(summary.paidValue)}
        />
        <Metric
          label="Not paid"
          value={String(summary.unpaidCount)}
          hint={formatCurrency(summary.unpaidValue)}
        />
        <Metric label="Expenses" value={formatCurrency(summary.expenses)} />
        <Metric
          label="Projects"
          value={String(summary.projects.length)}
          hint="All client projects"
        />
      </section>

      <Card className="mt-6">
        <CardHeader
          title="Project payments"
          description="Mark a project as paid once its payment has been received. There is no partial state."
        />
        {summary.projects.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title="No projects yet"
              description="Create a project for a client to start tracking its payment."
            />
          </div>
        ) : (
          <div className="mt-5">
            <TableWrap>
              <thead>
                <tr>
                  <Th>Project</Th>
                  <Th>Client</Th>
                  <Th>Budget</Th>
                  <Th>Payment</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {summary.projects.map(({ project, clientName }) => (
                  <tr key={project.id}>
                    <Td>
                      <p className="font-medium text-zinc-200">{project.name}</p>
                      <p className="text-xs text-zinc-600">{project.serviceType}</p>
                    </Td>
                    <Td className="text-zinc-400">{clientName ?? "—"}</Td>
                    <Td className="text-zinc-300">{formatCurrency(project.budget)}</Td>
                    <Td>
                      <StatusBadge
                        status={project.paymentStatus}
                        label={PROJECT_PAYMENT_STATUS_LABELS[project.paymentStatus]}
                      />
                    </Td>
                    <Td>
                      <ApiButton
                        action={`/api/projects/${project.id}`}
                        method="PATCH"
                        body={{
                          paymentStatus:
                            project.paymentStatus === "paid" ? "unpaid" : "paid",
                        }}
                        label={
                          project.paymentStatus === "paid"
                            ? "Mark as not paid"
                            : "Mark as paid"
                        }
                        variant={project.paymentStatus === "paid" ? "secondary" : "success"}
                        successMessage="Payment status updated."
                      />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </div>
        )}
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title="Record an expense" description="Company costs, optionally tied to a project." />
          <ApiForm
            action="/api/expenses"
            submitLabel="Add expense"
            successMessage="Expense recorded."
            resetOnSuccess
            variant="secondary"
            className="mt-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <input
                  name="category"
                  required
                  minLength={2}
                  className={inputClass}
                  placeholder="Software"
                />
              </Field>
              <Field label="Amount">
                <input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Description">
              <input
                name="description"
                required
                minLength={3}
                className={inputClass}
                placeholder="Monthly hosting"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Incurred on">
                <input name="incurredAt" type="date" className={inputClass} />
              </Field>
              <Field label="Project (optional)">
                <select name="projectId" className={inputClass} defaultValue="">
                  <option value="">No project</option>
                  {projectOptions.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </ApiForm>
        </Card>

        <Card>
          <CardHeader title="Recent expenses" description="Newest first." />
          {recentExpenses.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">No expenses recorded yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {recentExpenses.map(({ expense, projectName }) => (
                <li
                  key={expense.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 text-sm"
                >
                  <div>
                    <p className="text-zinc-300">
                      {expense.description}{" "}
                      <span className="text-xs text-zinc-600">· {expense.category}</span>
                    </p>
                    <p className="text-xs text-zinc-600">
                      {formatDate(expense.incurredAt)}
                      {projectName ? ` · ${projectName}` : ""}
                    </p>
                  </div>
                  <span className="text-zinc-400">{formatCurrency(expense.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-zinc-600">{hint}</p>}
    </div>
  );
}

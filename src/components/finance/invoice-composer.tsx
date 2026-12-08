"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";

import { buttonClass } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { formatCurrency } from "@/lib/format";
import {
  INVOICE_KINDS,
  INVOICE_KIND_LABELS,
} from "@/types/domain";

type Option = { id: string; name: string };
type ProjectOption = Option & { clientId: string };
type MilestoneOption = Option & { projectId: string };

type Line = { key: string; description: string; quantity: string; unitPrice: string };

export function InvoiceComposer({
  clients,
  projects,
  milestones,
}: {
  clients: Option[];
  projects: ProjectOption[];
  milestones: MilestoneOption[];
}) {
  const router = useRouter();
  const toast = useToast();

  const counter = useRef(1);
  const [items, setItems] = useState<Line[]>([
    { key: "line-1", description: "", quantity: "1", unitPrice: "" },
  ]);

  const [clientId, setClientId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [milestoneId, setMilestoneId] = useState("");
  const [kind, setKind] = useState<string>("standard");
  const [status, setStatus] = useState("draft");
  const [currency, setCurrency] = useState("USD");
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [discount, setDiscount] = useState("0");
  const [tax, setTax] = useState("0");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projectOptions = useMemo(
    () => projects.filter((project) => !clientId || project.clientId === clientId),
    [projects, clientId],
  );
  const milestoneOptions = useMemo(
    () => milestones.filter((milestone) => milestone.projectId === projectId),
    [milestones, projectId],
  );

  const subtotalCents = items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice) || 0;
    return sum + Math.round(quantity * unitPrice * 100);
  }, 0);
  const discountCents = Math.min(
    Math.max(0, Math.round((Number(discount) || 0) * 100)),
    subtotalCents,
  );
  const taxCents = Math.max(0, Math.round((Number(tax) || 0) * 100));
  const totalCents = subtotalCents - discountCents + taxCents;
  // Intl throws on incomplete codes while the user is still typing.
  const displayCurrency = /^[A-Z]{3}$/.test(currency) ? currency : "USD";

  function updateItem(key: string, patch: Partial<Line>) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  }

  function addItem() {
    counter.current += 1;
    setItems((current) => [
      ...current,
      { key: `line-${counter.current}`, description: "", quantity: "1", unitPrice: "" },
    ]);
  }

  function removeItem(key: string) {
    setItems((current) =>
      current.length === 1 ? current : current.filter((item) => item.key !== key),
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const payload = {
      clientId,
      projectId: projectId || null,
      milestoneId: milestoneId || null,
      kind,
      status,
      currency,
      issueDate: issueDate || null,
      dueDate: dueDate || null,
      description: description || null,
      paymentTerms: paymentTerms || null,
      notes: notes || null,
      discount: Number(discount) || 0,
      tax: Number(tax) || 0,
      items: items
        .filter((item) => item.description.trim())
        .map((item) => ({
          description: item.description.trim(),
          quantity: Number(item.quantity) || 0,
          unitPrice: Number(item.unitPrice) || 0,
        })),
    };

    if (!payload.clientId) {
      setError("Choose a client.");
      return;
    }
    if (payload.items.length === 0) {
      setError("Add at least one line item with a description.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await response.json()) as {
        data?: { id: string };
        error?: { message?: string; details?: Array<{ message?: string }> };
      };
      if (!response.ok) {
        throw new Error(
          json.error?.details?.[0]?.message ??
            json.error?.message ??
            "Could not create the invoice.",
        );
      }

      toast.push({ title: "Invoice created.", tone: "success" });
      router.push(`/finance/invoices/${json.data?.id ?? ""}`);
      router.refresh();
    } catch (caught) {
      const message = (caught as Error).message;
      setError(message);
      toast.push({ title: "Could not create invoice", description: message, tone: "error" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
          <h2 className="text-base font-semibold text-white">Invoice details</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Client">
              <select
                value={clientId}
                onChange={(event) => {
                  setClientId(event.target.value);
                  setProjectId("");
                  setMilestoneId("");
                }}
                required
                className={inputClass}
              >
                <option value="">Select a client…</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Project (optional)">
              <select
                value={projectId}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setMilestoneId("");
                }}
                className={inputClass}
              >
                <option value="">No project</option>
                {projectOptions.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Milestone (optional)" hint="Bill a specific milestone of the project.">
              <select
                value={milestoneId}
                onChange={(event) => setMilestoneId(event.target.value)}
                disabled={!projectId}
                className={inputClass}
              >
                <option value="">No milestone</option>
                {milestoneOptions.map((milestone) => (
                  <option key={milestone.id} value={milestone.id}>
                    {milestone.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Billing type">
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                className={inputClass}
              >
                {INVOICE_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {INVOICE_KIND_LABELS[option]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Issue date">
              <input
                type="date"
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Due date">
              <input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="mt-4 grid gap-4">
            <Field label="Short description (optional)">
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={inputClass}
                placeholder="Website redesign milestone 2"
              />
            </Field>
            <Field label="Payment terms (optional)" hint="Shown to the client on the portal.">
              <input
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
                className={inputClass}
                placeholder="Net 30 · bank transfer"
              />
            </Field>
            <Field
              label="Internal notes (optional)"
              hint="Never shown in the client portal."
            >
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={2}
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-white">Line items</h2>
            <button type="button" onClick={addItem} className={buttonClass("secondary", "sm")}>
              + Add line
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {items.map((item, index) => (
              <div
                key={item.key}
                className="grid gap-3 rounded-lg border border-zinc-800 bg-[#0d0d10] p-3 sm:grid-cols-[1fr_6rem_8rem_auto] sm:items-end"
              >
                <Field label={`Description ${index + 1}`}>
                  <input
                    value={item.description}
                    onChange={(event) =>
                      updateItem(item.key, { description: event.target.value })
                    }
                    className={inputClass}
                    placeholder="Design and development"
                  />
                </Field>
                <Field label="Qty">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={item.quantity}
                    onChange={(event) =>
                      updateItem(item.key, { quantity: event.target.value })
                    }
                    className={inputClass}
                  />
                </Field>
                <Field label="Unit price">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={item.unitPrice}
                    onChange={(event) =>
                      updateItem(item.key, { unitPrice: event.target.value })
                    }
                    className={inputClass}
                    placeholder="0.00"
                  />
                </Field>
                <button
                  type="button"
                  onClick={() => removeItem(item.key)}
                  disabled={items.length === 1}
                  className="mb-0.5 rounded-lg px-3 py-2 text-xs text-zinc-500 transition hover:bg-zinc-800 hover:text-red-300 disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="space-y-6">
        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
          <h2 className="text-base font-semibold text-white">Totals</h2>
          <div className="mt-4 space-y-3">
            <Field label="Currency">
              <input
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
                maxLength={3}
                className={inputClass}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Discount">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Tax">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={tax}
                  onChange={(event) => setTax(event.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <dl className="mt-4 space-y-2 border-t border-zinc-800 pt-4 text-sm">
            <div className="flex justify-between text-zinc-400">
              <dt>Subtotal</dt>
              <dd>{formatCurrency((subtotalCents / 100).toFixed(2), displayCurrency)}</dd>
            </div>
            <div className="flex justify-between text-zinc-400">
              <dt>Discount</dt>
              <dd>−{formatCurrency((discountCents / 100).toFixed(2), displayCurrency)}</dd>
            </div>
            <div className="flex justify-between text-zinc-400">
              <dt>Tax</dt>
              <dd>{formatCurrency((taxCents / 100).toFixed(2), displayCurrency)}</dd>
            </div>
            <div className="flex justify-between border-t border-zinc-800 pt-2 text-base font-semibold text-white">
              <dt>Total</dt>
              <dd>{formatCurrency((totalCents / 100).toFixed(2), displayCurrency)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-zinc-600">
            Totals are recalculated by the server from line items, discount and tax.
          </p>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-[#111114] p-5 md:p-6">
          <h2 className="text-base font-semibold text-white">Issue</h2>
          <div className="mt-4">
            <Field label="Status">
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className={inputClass}
              >
                <option value="draft">Draft (hidden from client)</option>
                <option value="sent">Pending (visible to client)</option>
              </select>
            </Field>
          </div>

          {error && (
            <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className={buttonClass("primary", "md", "mt-4 w-full")}
          >
            {pending ? "Creating…" : "Create invoice"}
          </button>
        </section>
      </div>
    </form>
  );
}

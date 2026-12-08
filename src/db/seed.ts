import { eq, isNull, sql } from "drizzle-orm";

import type { DbHandle } from "@/db/client";
import {
  agents as agentsTable,
  clients,
  conversations,
  invoices,
  knowledgeDocuments,
  leadActivities,
  leads,
  messages,
  milestones,
  paymentMethods,
  payments,
  projectUpdates,
  projects,
  proposals,
  supportTickets,
  tasks,
  users,
  workflows,
} from "@/db/schema";
import { agents as agentSeed } from "@/data/agents";
import { resolveDefaultAgentModel } from "@/lib/ai/defaults";
import { hashPassword } from "@/lib/auth/password";
import { workflowDefinitions } from "@/lib/workflows/definitions";

const DEV_FOUNDER_EMAIL = "founder@nexalabs.local";
const DEV_FOUNDER_PASSWORD = "nexa-dev-password";
const DEV_CLIENT_EMAIL = "client@nexalabs.local";
const DEV_CLIENT_PASSWORD = "nexa-dev-client";

function isDemoEnabled(explicit?: boolean): boolean {
  if (explicit !== undefined) return explicit;
  if (process.env.SEED_DEMO_DATA === "true") return true;
  if (process.env.SEED_DEMO_DATA === "false") return false;
  return process.env.NODE_ENV !== "production";
}

async function seedAgents(handle: DbHandle): Promise<void> {
  const [row] = await handle.db
    .select({ count: sql<number>`count(*)::int` })
    .from(agentsTable);

  if ((row?.count ?? 0) > 0) return;

  await handle.db.insert(agentsTable).values(
    agentSeed.map((agent) => ({
      id: agent.id,
      name: agent.name,
      department: agent.department,
      category: agent.category,
      role: agent.role,
      description: agent.description,
      systemInstructions: agent.systemInstructions,
      responsibilities: agent.responsibilities,
      capabilities: agent.capabilities,
      status: agent.status,
      modelProvider: agent.configuration.modelProvider,
      modelName: agent.configuration.modelName,
      temperature: agent.configuration.temperature,
      maxRetries: agent.configuration.maxRetries,
      canAccessKnowledge: agent.permissions.canAccessKnowledge,
      canUseExternalTools: agent.permissions.canUseExternalTools,
      canAccessClientData: agent.permissions.canAccessClientData,
      requiresApprovalForExternalActions:
        agent.permissions.requiresApprovalForExternalActions,
      tools: agent.tools,
      createdAt: new Date(agent.createdAt),
      updatedAt: new Date(agent.updatedAt),
    })),
  );

  console.info(`[db] seeded ${agentSeed.length} agent definitions`);
}

/**
 * Bind agents that have no provider to the server's default real provider.
 *
 * This keeps the project usable out of the box with a single free key (Gemini by
 * default) without weakening the "fail honestly" rule: if no provider is
 * configured, nothing is written and execution still fails with a real error.
 * Agents that already have an explicit provider are never touched.
 */
async function seedAgentProviders(handle: DbHandle): Promise<void> {
  const target = resolveDefaultAgentModel();
  if (!target) return;

  const updated = await handle.db
    .update(agentsTable)
    .set({
      modelProvider: target.provider,
      modelName: target.model,
      updatedAt: new Date(),
    })
    .where(isNull(agentsTable.modelProvider))
    .returning({ id: agentsTable.id });

  if (updated.length > 0) {
    const label = target.model ? `${target.provider}/${target.model}` : target.provider;
    console.info(`[db] bound ${updated.length} agent(s) to the default provider ${label}`);
  }
}

async function seedWorkflows(handle: DbHandle): Promise<void> {
  await handle.db
    .insert(workflows)
    .values(
      workflowDefinitions.map((workflow) => ({
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        trigger: workflow.trigger,
        schedule: workflow.schedule,
        enabled: workflow.enabled,
      })),
    )
    .onConflictDoNothing();
}

/**
 * Default manually offered payment options. These are coordination labels only:
 * no bank credentials, card details or gateway tokens are stored.
 */
async function seedPaymentMethods(handle: DbHandle): Promise<void> {
  await handle.db
    .insert(paymentMethods)
    .values([
      {
        name: "Bank transfer",
        instructions:
          "The Nexa Labs finance team shares the receiving account details once an arrangement is agreed.",
        sortOrder: 10,
      },
      {
        name: "Cash",
        instructions: "Pay in person and ask for a written receipt.",
        sortOrder: 20,
      },
      {
        name: "Cheque",
        instructions: "Cheques are recorded manually when received.",
        sortOrder: 30,
      },
    ])
    .onConflictDoNothing();
}

async function seedFounder(handle: DbHandle): Promise<void> {
  const existing = await handle.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "founder"))
    .limit(1);

  if (existing.length > 0) return;

  const email = (process.env.FOUNDER_EMAIL ?? DEV_FOUNDER_EMAIL).toLowerCase();
  const password =
    process.env.FOUNDER_PASSWORD ??
    (process.env.NODE_ENV === "production" ? null : DEV_FOUNDER_PASSWORD);

  if (!password) {
    console.warn(
      "[db] FOUNDER_EMAIL/FOUNDER_PASSWORD are not configured. No founder account was created. " +
        "Set them and run `npm run db:seed` before signing in.",
    );
    return;
  }

  await handle.db.insert(users).values({
    email,
    name: "Founder",
    passwordHash: await hashPassword(password),
    role: "founder",
  });

  if (process.env.NODE_ENV !== "production" && !process.env.FOUNDER_PASSWORD) {
    console.info(
      `[db] development founder account: ${email} / ${DEV_FOUNDER_PASSWORD}`,
    );
  }
}

async function seedDemoData(handle: DbHandle): Promise<void> {
  const demoEmail = "ops@northwind.example";
  const existingClient = await handle.db
    .select({ id: clients.id })
    .from(clients)
    .where(eq(clients.email, demoEmail))
    .limit(1);

  if (existingClient.length > 0) return;

  const [client] = await handle.db
    .insert(clients)
    .values({
      name: "Northwind Studio",
      contactName: "Ava Chen",
      email: demoEmail,
      phone: "+1 555 0142",
      industry: "Design & Retail",
      website: "https://northwind.example",
      status: "active",
      notes: "Development sample account. Safe to remove.",
    })
    .returning({ id: clients.id });

  if (!client) return;

  const clientPassword =
    process.env.DEMO_CLIENT_PASSWORD ??
    (process.env.NODE_ENV === "production" ? null : DEV_CLIENT_PASSWORD);

  if (clientPassword) {
    await handle.db
      .insert(users)
      .values({
        email: DEV_CLIENT_EMAIL,
        name: "Ava Chen",
        passwordHash: await hashPassword(clientPassword),
        role: "client",
        clientId: client.id,
      })
      .onConflictDoNothing();
  }

  const now = new Date();
  const daysFromNow = (days: number) =>
    new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const [project] = await handle.db
    .insert(projects)
    .values({
      clientId: client.id,
      name: "Northwind website redesign",
      serviceType: "Website Development",
      description:
        "A complete redesign of the Northwind Studio marketing site with a new design system and CMS.",
      requirements:
        "Responsive marketing site, case-study templates, CMS for the Northwind team, analytics.",
      status: "in_progress",
      startDate: daysFromNow(-24),
      dueDate: daysFromNow(24),
      budget: "9600.00",
    })
    .returning({ id: projects.id });

  if (!project) return;

  await handle.db
    .insert(milestones)
    .values([
      {
        projectId: project.id,
        title: "Discovery and requirements",
        description: "Stakeholder interviews, content audit and technical requirements.",
        position: 1,
        status: "completed" as const,
        dueDate: daysFromNow(-18),
        completedAt: daysFromNow(-19),
      },
      {
        projectId: project.id,
        title: "UI/UX design",
        description: "Wireframes, visual direction and responsive page designs.",
        position: 2,
        status: "awaiting_approval" as const,
        dueDate: daysFromNow(-3),
      },
      {
        projectId: project.id,
        title: "Development",
        description: "Implementation of the approved designs and CMS integration.",
        position: 3,
        status: "in_progress" as const,
        dueDate: daysFromNow(14),
      },
      {
        projectId: project.id,
        title: "Quality assurance",
        description: "Cross-browser, accessibility and security checks.",
        position: 4,
        status: "pending" as const,
        dueDate: daysFromNow(19),
      },
      {
        projectId: project.id,
        title: "Launch and handover",
        description: "Deployment, analytics setup and team training.",
        position: 5,
        status: "pending" as const,
        dueDate: daysFromNow(24),
      },
    ]);

  await handle.db.insert(tasks).values([
    {
      title: "Implement responsive homepage",
      description:
        "Build the approved homepage design with responsive breakpoints and accessible navigation.",
      priority: "high" as const,
      status: "assigned" as const,
      assignedAgentId: "web-development",
      projectId: project.id,
      clientId: client.id,
      dueAt: daysFromNow(7),
      requiresApproval: false,
    },
    {
      title: "Prepare design approval summary",
      description:
        "Summarise the UI/UX milestone for the client and request approval.",
      priority: "medium" as const,
      status: "pending" as const,
      assignedAgentId: "ui-ux-design",
      projectId: project.id,
      clientId: client.id,
      dueAt: daysFromNow(2),
      requiresApproval: true,
      approvalStatus: "pending" as const,
    },
    {
      title: "Security review of contact form",
      description:
        "Review input validation, rate limiting and spam protection for the contact form.",
      priority: "medium" as const,
      status: "backlog" as const,
      assignedAgentId: "quality-security",
      projectId: project.id,
      clientId: client.id,
      dueAt: daysFromNow(12),
      requiresApproval: false,
    },
  ]);

  await handle.db.insert(projectUpdates).values({
    projectId: project.id,
    title: "Design milestone ready for review",
    body:
      "Our design team has finished the responsive page designs. You can review the milestone and approve it from your project page. Once approved, development will continue on the final design.",
    clientVisible: true,
  });

  const [invoice] = await handle.db
    .insert(invoices)
    .values({
      clientId: client.id,
      projectId: project.id,
      number: "INV-1001",
      status: "partially_paid",
      issueDate: daysFromNow(-14),
      dueDate: daysFromNow(7),
      subtotal: "4800.00",
      tax: "0.00",
      total: "4800.00",
      currency: "USD",
      notes: "Development sample invoice.",
    })
    .returning({ id: invoices.id });

  if (invoice) {
    await handle.db.insert(payments).values({
      invoiceId: invoice.id,
      amount: "2400.00",
      method: "bank_transfer",
      reference: "SAMPLE-PAYMENT-1",
    });
  }

  await handle.db.insert(knowledgeDocuments).values({
    title: "Northwind Studio brand notes",
    category: "Client",
    scope: "client",
    clientId: client.id,
    content:
      "Northwind Studio prefers a warm, editorial visual style. Primary colour is deep green. Avoid stock photography; use their own product photography. All copy should use sentence case.",
    tags: ["brand", "design"],
  });

  await handle.db.insert(supportTickets).values({
    clientId: client.id,
    subject: "Question about the design review",
    description:
      "We would like to know whether the mobile navigation can be reviewed separately from the desktop design.",
    status: "open",
    priority: "medium",
  });

  const [conversation] = await handle.db
    .insert(conversations)
    .values({
      clientId: client.id,
      projectId: project.id,
      subject: "Northwind redesign",
      status: "open",
    })
    .returning({ id: conversations.id });

  if (conversation) {
    await handle.db.insert(messages).values({
      conversationId: conversation.id,
      senderRole: "nexa",
      body:
        "Welcome to your Nexa Labs project space. The design milestone is ready for your review.",
    });
  }

  const [lead] = await handle.db
    .insert(leads)
    .values({
      companyName: "Harbor & Field",
      contactName: "Maya Ortiz",
      email: "maya@harborfield.example",
      industry: "Hospitality",
      website: "https://harborfield.example",
      source: "Referral",
      status: "qualified" as const,
      notes: "Development sample lead. Interested in a booking website.",
      estimatedValue: "12500.00",
      followUpAt: daysFromNow(3),
    })
    .returning({ id: leads.id });

  if (lead) {
    await handle.db.insert(leadActivities).values({
      leadId: lead.id,
      type: "note",
      note: "Initial discovery call completed. Requirements to follow.",
    });

    await handle.db.insert(proposals).values({
      leadId: lead.id,
      title: "Harbor & Field booking website",
      scope:
        "Design and build a responsive booking website with availability calendar and Stripe-ready payment flow.",
      deliverables: ["UX wireframes", "Responsive website", "Booking backend", "Launch support"],
      price: "12500.00",
      timeline: "8 weeks",
      status: "draft" as const,
      validUntil: daysFromNow(21),
    });
  }

  console.info(
    "[db] seeded development sample data (client: Northwind Studio). " +
      "Set SEED_DEMO_DATA=false to disable.",
  );
}

export async function seedDatabase(
  handle: DbHandle,
  options?: { includeDemoData?: boolean },
): Promise<void> {
  await seedAgents(handle);
  await seedAgentProviders(handle);
  await seedWorkflows(handle);
  await seedPaymentMethods(handle);
  await seedFounder(handle);

  if (isDemoEnabled(options?.includeDemoData)) {
    await seedDemoData(handle);
  }
}

import type { MilestoneStatus } from "@/types/domain";

const MILESTONE_WEIGHT: Record<MilestoneStatus, number> = {
  pending: 0,
  in_progress: 50,
  awaiting_approval: 75,
  approved: 100,
  completed: 100,
  blocked: 0,
};

/**
 * Progress is derived from recorded milestone states. It is never stored as an
 * arbitrary number, so the client portal cannot show progress that the work has
 * not actually reached.
 */
export function computeProjectProgress(
  milestones: Array<{ status: MilestoneStatus }>,
): number {
  if (milestones.length === 0) return 0;
  const total = milestones.reduce(
    (sum, milestone) => sum + MILESTONE_WEIGHT[milestone.status],
    0,
  );
  return Math.round(total / milestones.length);
}

export function nextMilestone<T extends { status: MilestoneStatus; position: number }>(
  milestones: T[],
): T | null {
  const open = milestones
    .filter((milestone) => milestone.status !== "completed" && milestone.status !== "approved")
    .sort((a, b) => a.position - b.position);
  return open[0] ?? null;
}

export type MilestoneTemplate = { title: string; description: string };

const WEBSITE_TEMPLATE: MilestoneTemplate[] = [
  { title: "Order received", description: "Order confirmed and project created." },
  { title: "Requirements gathering", description: "Collect goals, content and technical requirements." },
  { title: "Requirements approval", description: "Client approves the written requirements." },
  { title: "UI/UX design", description: "Wireframes and visual design for key pages." },
  { title: "Design approval", description: "Client reviews and approves the design." },
  { title: "Development", description: "Implement the approved design and functionality." },
  { title: "Quality assurance", description: "Functional, accessibility and security checks." },
  { title: "Client review", description: "Client reviews the staging build." },
  { title: "Revisions", description: "Address approved revision requests." },
  { title: "Deployment", description: "Deploy to production after approval." },
  { title: "Final delivery", description: "Hand over credentials, documentation and training." },
  { title: "Project completed", description: "Project closed." },
];

const MOBILE_TEMPLATE: MilestoneTemplate[] = [
  { title: "Order received", description: "Order confirmed and project created." },
  { title: "Requirements and platform decisions", description: "Define features, platforms and constraints." },
  { title: "UX flows", description: "Core user flows and wireframes." },
  { title: "UI design", description: "Visual design for all screens." },
  { title: "Design approval", description: "Client approves the design." },
  { title: "Development", description: "Implement the application and API integration." },
  { title: "Quality assurance", description: "Device testing and security review." },
  { title: "Beta review", description: "Client reviews a beta build." },
  { title: "Release preparation", description: "Store assets, privacy and release checklist." },
  { title: "Release", description: "Publish after human approval." },
  { title: "Project completed", description: "Project closed." },
];

const AI_TEMPLATE: MilestoneTemplate[] = [
  { title: "Discovery", description: "Define the use case, data and success criteria." },
  { title: "Technical design", description: "Architecture, model choice, guardrails and evaluation plan." },
  { title: "Prototype", description: "Working prototype with representative data." },
  { title: "Evaluation", description: "Measure quality, safety and failure modes." },
  { title: "Production implementation", description: "Integrate with the client's systems." },
  { title: "Security review", description: "Review data handling, permissions and prompt injection risks." },
  { title: "Client acceptance", description: "Client validates the agreed evaluation criteria." },
  { title: "Deployment", description: "Deploy after approval." },
  { title: "Project completed", description: "Project closed." },
];

const MARKETING_TEMPLATE: MilestoneTemplate[] = [
  { title: "Discovery and audit", description: "Audit current channels, analytics and content." },
  { title: "Strategy", description: "Channels, audiences, content plan and measurement." },
  { title: "Strategy approval", description: "Client approves the plan." },
  { title: "Content production", description: "Create the agreed assets." },
  { title: "Launch", description: "Publish after approval." },
  { title: "Measurement", description: "Report real performance data." },
  { title: "Optimisation", description: "Adjust based on measured results." },
  { title: "Project completed", description: "Project closed." },
];

const DESIGN_TEMPLATE: MilestoneTemplate[] = [
  { title: "Discovery", description: "Brand and product discovery." },
  { title: "Concepts", description: "Initial directions and moodboards." },
  { title: "Concept approval", description: "Client selects a direction." },
  { title: "Design system", description: "Components, typography and tokens." },
  { title: "Final designs", description: "Production-ready designs." },
  { title: "Design approval", description: "Client signs off." },
  { title: "Handover", description: "Deliver source files and documentation." },
  { title: "Project completed", description: "Project closed." },
];

const GENERIC_TEMPLATE: MilestoneTemplate[] = [
  { title: "Discovery", description: "Understand the objective and constraints." },
  { title: "Plan and approval", description: "Scope, timeline and deliverables approved." },
  { title: "Execution", description: "Deliver the agreed work." },
  { title: "Quality review", description: "Internal quality and security checks." },
  { title: "Client review", description: "Client reviews and requests revisions." },
  { title: "Final delivery", description: "Deliver the final work." },
  { title: "Project completed", description: "Project closed." },
];

export function templateForService(serviceType: string): MilestoneTemplate[] {
  const value = serviceType.toLowerCase();
  if (value.includes("website") || value.includes("web")) return WEBSITE_TEMPLATE;
  if (value.includes("mobile") || value.includes("app")) return MOBILE_TEMPLATE;
  if (value.includes("ai") || value.includes("chatbot") || value.includes("automation")) {
    return AI_TEMPLATE;
  }
  if (value.includes("marketing") || value.includes("seo") || value.includes("social")) {
    return MARKETING_TEMPLATE;
  }
  if (value.includes("design") || value.includes("brand") || value.includes("ux")) {
    return DESIGN_TEMPLATE;
  }
  return GENERIC_TEMPLATE;
}

export const serviceTypes = [
  "Website Development",
  "Web Application",
  "Mobile Application",
  "AI Solution",
  "UI/UX Design",
  "Digital Marketing",
  "Creative Media",
  "Consulting",
];

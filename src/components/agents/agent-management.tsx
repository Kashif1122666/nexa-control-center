"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { buttonClass } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import type { AgentView } from "@/lib/agents/view";
import type { AgentCategory } from "@/types/domain";

const categories: Array<"All" | AgentCategory> = [
  "All",
  "Operations",
  "Growth",
  "Development",
  "Creative",
  "Quality",
  "Support",
];

export default function AgentManagement({ agents }: { agents: AgentView[] }) {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<"All" | AgentCategory>("All");

  const filteredAgents = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return agents.filter((agent) => {
      const matchesCategory =
        activeCategory === "All" || agent.category === activeCategory;

      const searchableContent = [
        agent.name,
        agent.department,
        agent.role,
        agent.description,
        ...agent.capabilities,
        ...agent.responsibilities,
      ]
        .join(" ")
        .toLowerCase();

      return matchesCategory && searchableContent.includes(searchText);
    });
  }, [agents, search, activeCategory]);

  const countByStatus = (status: string) =>
    agents.filter((agent) => agent.status === status).length;

  const activeCount = agents.filter(
    (agent) => agent.status === "idle" || agent.status === "working",
  ).length;

  return (
    <div>
      <header className="flex flex-col justify-between gap-5 border-b border-zinc-800 pb-7 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-400">
            Company departments
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
            AI Agent Management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500">
            Manage specialized AI agents, their instructions, model configuration,
            permissions and execution history. Configuration is persisted in
            PostgreSQL.
          </p>
        </div>
        <Link href="/agents/new" className={buttonClass("primary")}>
          + New agent
        </Link>
      </header>

      <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total agents" value={agents.length} description="Registered definitions" />
        <Stat label="Active" value={activeCount} description="Idle or working" />
        <Stat
          label="With errors"
          value={countByStatus("error")}
          description="Need attention"
        />
        <Stat
          label="Departments"
          value={new Set(agents.map((agent) => agent.department)).size}
          description="Company departments"
        />
      </section>

      <section className="mt-9">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Company agents</h2>
            <p className="mt-1 text-sm text-zinc-500">
              Browse agents by department or capability.
            </p>
          </div>

          <input
            type="search"
            placeholder="Search agents, departments, capabilities…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-[#111114] px-4 py-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-blue-500 lg:max-w-md"
          />
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto pb-2">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setActiveCategory(category)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-sm transition ${
                activeCategory === category
                  ? "bg-blue-600 text-white"
                  : "border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredAgents.map((agent) => (
          <Link
            key={agent.id}
            href={`/agents/${agent.id}`}
            className="block rounded-xl border border-zinc-800 bg-[#111114] p-5 transition hover:border-blue-500/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-lg font-semibold text-blue-400">
                {agent.name.charAt(0)}
              </div>
              <StatusBadge status={agent.status} />
            </div>

            <h3 className="mt-4 text-lg font-semibold">{agent.name}</h3>
            <p className="mt-1 text-xs font-medium text-blue-400">{agent.department}</p>
            <p className="mt-2 text-xs text-zinc-500">{agent.role}</p>
            <p className="mt-3 line-clamp-3 min-h-12 text-sm leading-6 text-zinc-500">
              {agent.description}
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-zinc-800 pt-3">
              {agent.capabilities.slice(0, 3).map((capability) => (
                <span
                  key={capability}
                  className="rounded-md bg-zinc-800/70 px-2 py-1 text-[11px] text-zinc-300"
                >
                  {capability}
                </span>
              ))}
              {agent.capabilities.length > 3 && (
                <span className="px-1 py-1 text-[11px] text-zinc-600">
                  +{agent.capabilities.length - 3}
                </span>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-3 text-xs">
              <span className="text-zinc-600">Model</span>
              <span className={agent.configuration.modelProvider ? "text-zinc-300" : "text-amber-400/80"}>
                {agent.configuration.modelProvider
                  ? `${agent.configuration.modelProvider} / ${agent.configuration.modelName ?? "default"}`
                  : "Not configured"}
              </span>
            </div>
          </Link>
        ))}
      </section>

      {filteredAgents.length === 0 && (
        <div className="mt-5 rounded-xl border border-zinc-800 bg-[#111114] py-16 text-center">
          <p className="font-medium">No agents found</p>
          <p className="mt-2 text-sm text-zinc-500">
            Try another search term or department.
          </p>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  description,
}: {
  label: string;
  value: number;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-zinc-600">{description}</p>
    </div>
  );
}

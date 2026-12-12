'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { ProjectCaseStudy, ProjectCategory } from '@/content/site';

const CATEGORIES: Array<'All' | ProjectCategory> = [
  'All',
  'Offline-First POS',
  'SaaS & ERP',
  'AI & Vision',
  'Web & Marketplace',
];

export function ProjectsFilterGrid({ projects }: { projects: ProjectCaseStudy[] }) {
  const [selected, setSelected] = useState<'All' | ProjectCategory>('All');

  const filtered =
    selected === 'All' ? projects : projects.filter((project) => project.category === selected);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter projects by category">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelected(category)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              selected === category
                ? 'border-[#CF0E21] bg-[#CF0E21] text-white'
                : 'border-[#1F1F26] bg-[#0E0E12] text-zinc-300 hover:border-zinc-600 hover:text-white'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {filtered.map((project) => (
          <Link
            key={project.slug}
            href={`/projects/${project.slug}`}
            className="group flex flex-col justify-between rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6 transition-colors hover:border-[#CF0E21]/60"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="rounded-full border border-[#1F1F26] bg-[#050507] px-2.5 py-1 text-zinc-300">
                  {project.category}
                </span>
                <span className="font-mono">{project.year}</span>
              </div>
              <h2 className="mt-4 flex items-center justify-between text-xl font-semibold text-white group-hover:text-[#E6192E]">
                <span>{project.title}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#CF0E21]" />
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{project.summary}</p>
            </div>

            <div className="mt-6 flex flex-wrap gap-1.5">
              {project.stack.map((tech) => (
                <span
                  key={tech}
                  className="rounded-md bg-[#050507] px-2 py-1 font-mono text-[11px] text-zinc-300 ring-1 ring-[#1F1F26]"
                >
                  {tech}
                </span>
              ))}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

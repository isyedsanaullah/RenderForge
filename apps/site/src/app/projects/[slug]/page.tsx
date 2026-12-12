import type { Metadata } from 'next';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PROJECTS } from '@/content/site';

export function generateStaticParams() {
  return PROJECTS.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = PROJECTS.find((p) => p.slug === slug);
  if (!project) return { title: 'Project Not Found' };
  return {
    title: project.title,
    description: project.summary,
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = PROJECTS.find((p) => p.slug === slug);
  if (!project) notFound();

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <Link
        href="/projects"
        className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>All case studies</span>
      </Link>

      <div className="mt-6">
        <div className="flex items-center gap-3 text-xs text-zinc-400">
          <span className="rounded-full border border-[#1F1F26] bg-[#0E0E12] px-3 py-1 text-zinc-200">
            {project.category}
          </span>
          <span className="font-mono">{project.year}</span>
        </div>
        <h1 className="mt-4 text-4xl font-bold text-white">{project.title}</h1>
        <p className="mt-4 text-base leading-relaxed text-zinc-300">{project.summary}</p>
      </div>

      <section className="mt-10 rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
        <h2 className="text-lg font-semibold text-white">Problem Solved</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">{project.problem}</p>
      </section>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
          <h2 className="text-lg font-semibold text-white">System Architecture</h2>
          <ul className="mt-4 space-y-2.5 text-sm text-zinc-300">
            {project.architecture.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
          <h2 className="text-lg font-semibold text-white">Features & Results</h2>
          <ul className="mt-4 space-y-2.5 text-sm text-zinc-300">
            {[...project.features, ...project.results].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {project.stack.map((tech) => (
          <span
            key={tech}
            className="rounded-md bg-[#0E0E12] px-3 py-1.5 font-mono text-xs text-zinc-300 ring-1 ring-[#1F1F26]"
          >
            {tech}
          </span>
        ))}
      </div>
    </main>
  );
}

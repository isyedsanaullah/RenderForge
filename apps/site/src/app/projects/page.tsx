import type { Metadata } from 'next';
import { ProjectsFilterGrid } from '@/components/ProjectsFilterGrid';
import { PROJECTS } from '@/content/site';

export const metadata: Metadata = {
  title: 'Projects & Case Studies',
  description:
    'Case studies across Offline-First POS, Multi-Tenant SaaS & ERP, AI Vision, and Web Platforms.',
};

export default function ProjectsPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Case Studies</p>
      <h1 className="mt-2 text-4xl font-bold text-white">Engineered Projects</h1>
      <p className="mt-3 max-w-2xl text-zinc-400">
        Systems built and verified across inventory wholesale, print SaaS, enterprise attendance, AI
        computer vision, and e-commerce.
      </p>

      <div className="mt-10">
        <ProjectsFilterGrid projects={PROJECTS} />
      </div>
    </main>
  );
}

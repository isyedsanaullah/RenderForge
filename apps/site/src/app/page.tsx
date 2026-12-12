import { SITE_PROFILE } from '@/content/site';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-20">
      <h1 className="text-4xl font-bold text-white">{SITE_PROFILE.brandName}</h1>
      <p className="mt-3 text-zinc-400">{SITE_PROFILE.headline}</p>
    </main>
  );
}

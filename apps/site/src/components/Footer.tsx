import Link from 'next/link';
import { SITE_PROFILE } from '@/content/site';
import { RfLogo } from './RfLogo';

export function Footer() {
  return (
    <footer className="border-t border-[#1F1F26] bg-[#0E0E12]">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-12 md:flex-row md:items-center md:justify-between">
        <div className="space-y-3">
          <RfLogo size="sm" />
          <p className="max-w-sm text-sm text-zinc-400">
            {SITE_PROFILE.ownerName} — {SITE_PROFILE.role} based in {SITE_PROFILE.location}.
          </p>
          <p className="text-xs text-zinc-400">
            © {new Date().getFullYear()} {SITE_PROFILE.brandName}. All rights reserved.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3">
          <div className="space-y-2">
            <p className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Navigation
            </p>
            <ul className="space-y-1.5 text-zinc-400">
              <li>
                <Link href="/products" className="hover:text-white">
                  Products
                </Link>
              </li>
              <li>
                <Link href="/projects" className="hover:text-white">
                  Projects
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Direct Contact
            </p>
            <ul className="space-y-1.5 text-zinc-400">
              <li>
                <a href={`mailto:${SITE_PROFILE.email}`} className="hover:text-white">
                  {SITE_PROFILE.email}
                </a>
              </li>
              <li>
                <a
                  href={SITE_PROFILE.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  WhatsApp ({SITE_PROFILE.phoneDisplay})
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-display text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Profiles
            </p>
            <ul className="space-y-1.5 text-zinc-400">
              <li>
                <a
                  href={SITE_PROFILE.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white"
                >
                  GitHub
                </a>
              </li>
              <li>
                <a href={SITE_PROFILE.linkedinUrl} className="hover:text-white">
                  LinkedIn
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}

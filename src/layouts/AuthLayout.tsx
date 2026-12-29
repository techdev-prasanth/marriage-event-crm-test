import { useState, type ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F7F5] lg:grid lg:grid-cols-12 items-stretch">
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden bg-[#1B4332]">
        {!imgFailed ? (
          <img
            src="/src/assets/images/auth_event_venue_1798547771568.jpg"
            alt="Sunlit courtyard venue styled for a formal reception with olive green botanicals"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1B4332] via-[#163829] to-[#10261D]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#10241B]/90 via-[#10241B]/45 to-[#10241B]/30" />

        <div className="relative z-10 p-10">
          <div className="inline-flex items-center gap-2.5 text-white">
            <CalendarDays className="w-5 h-5" />
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              Verdant Events
            </span>
          </div>
        </div>

        <div className="relative z-10 p-10 max-w-lg">
          <h2 className="font-display text-3xl font-semibold leading-tight text-white">
            Structured lead management and approvals for event teams.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/85">
            Track inquiries from first contact through proposal sign-off, score every event lead consistently, and keep a permanent audit history for your entire workspace.
          </p>
        </div>
      </div>

      <div className="flex min-h-screen lg:min-h-0 lg:col-span-6 flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 text-[#1B4332] lg:hidden">
            <CalendarDays className="w-5 h-5" />
            <span className="font-display text-lg font-semibold tracking-tight">
              Verdant Events
            </span>
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#1C211E]">
            {title}
          </h1>
          <p className="mt-2 text-sm text-[#4A544E]">{subtitle}</p>

          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}

import { useInView } from "../hooks/useInView";
import React, { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const COMPANIES = [
  {
    name: "GitHub",
    type: "Company",
    logo: "/logos/github.svg",
  },
  {
    name: "Google",
    type: "Company",
    logo: "/logos/google.svg",
  },
  {
    name: "Microsoft",
    type: "Company",
    logo: "/logos/microsoft.svg",
  },
  {
    name: "Meta",
    type: "Company",
    logo: "/logos/meta.svg",
  },
  {
    name: "Amazon",
    type: "Company",
    logo: "/logos/amazon.svg",
  },
  {
    name: "Vercel",
    type: "Company",
    logo: "/logos/vercel.svg",
  },
  {
    name: "Supabase",
    type: "Company",
    logo: "https://cdn.simpleicons.org/supabase",
  },
  {
    name: "Stripe",
    type: "Company",
    logo: "/logos/stripe.svg",
  },
  {
    name: "Linear",
    type: "Company",
    logo: "/logos/linear.svg",
  },
  {
    name: "Docker",
    type: "Company",
    logo: "https://cdn.simpleicons.org/docker/2496ED",
  },
  {
    name: "Postman",
    type: "Company",
    logo: "https://cdn.simpleicons.org/postman/FF6C37",
  },
  {
    name: "Netflix",
    type: "Company",
    logo: "https://cdn.simpleicons.org/netflix/E50914",
  },
];

const universityLogo = (domain) =>
  `https://www.google.com/s2/favicons?domain=${domain}&sz=48`;

const UNIVERSITIES = [
  {
    name: "IIT Bombay",
    subtitle: "Mumbai",
    type: "IIT",
    logo: "/logos/iit-bombay.png",
    emblem: "object-cover object-left scale-[1.5] translate-x-[11%] [clip-path:inset(0_17%_0_0)]",
    fallbackInitials: "IITB",
  },
  {
    name: "IIT Delhi",
    subtitle: "New Delhi",
    type: "IIT",
    logo: "/logos/iit-delhi.png",
    fallbackInitials: "IITD",
  },
  {
    name: "Stanford University",
    subtitle: "Stanford, California",
    type: "University",
    logo: universityLogo("stanford.edu"),
    fallbackInitials: "SU",
  },
  {
    name: "IIT Madras",
    subtitle: "Chennai",
    type: "IIT",
    logo: "/logos/iit-madras.png",
    emblem: "object-cover object-left",
    fallbackInitials: "IITM",
  },
  {
    name: "MIT",
    subtitle: "Cambridge, Massachusetts",
    type: "University",
    logo: universityLogo("mit.edu"),
    fallbackInitials: "MIT",
  },
  {
    name: "NIT Trichy",
    subtitle: "Tiruchirappalli",
    type: "NIT",
    logo: universityLogo("nitt.edu"),
    fallbackInitials: "NITT",
  },
  {
    name: "Harvard University",
    subtitle: "Cambridge, Massachusetts",
    type: "University",
    logo: universityLogo("harvard.edu"),
    fallbackInitials: "HU",
  },
  {
    name: "IIT Roorkee",
    subtitle: "Roorkee",
    type: "IIT",
    logo: "/logos/iit-roorkee.png",
    emblem: "object-cover object-left",
    fallbackInitials: "IITR",
  },
  {
    name: "BITS Pilani",
    subtitle: "Pilani, Rajasthan",
    type: "Institute",
    logo: universityLogo("bits-pilani.ac.in"),
    fallbackInitials: "BITS",
  },
  {
    name: "UC Berkeley",
    subtitle: "Berkeley, California",
    type: "University",
    logo: universityLogo("berkeley.edu"),
    fallbackInitials: "UCB",
  },
  {
    name: "Oxford University",
    subtitle: "Oxford, UK",
    type: "University",
    logo: universityLogo("ox.ac.uk"),
    fallbackInitials: "OX",
  },
  {
    name: "Cambridge University",
    subtitle: "Cambridge, UK",
    type: "University",
    logo: universityLogo("cam.ac.uk"),
    fallbackInitials: "CAM",
  },
];

const LogoCard = ({ item }) => {
  const [imageError, setImageError] = useState(false);

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 mr-3 bg-surface border border-hairline hover:border-edge rounded-[10px] transition-colors select-none shrink-0">
      <div className="size-9 rounded-lg bg-white text-slate-800 border border-hairline flex items-center justify-center p-1 shrink-0 overflow-hidden">
        {!imageError ? (
          <img
            src={item.logo}
            alt={`${item.name} logo`}
            loading="lazy"
            width="36" height="36"
            decoding="async"
            onError={() => setImageError(true)}
            className={`w-full h-full ${item.emblem || "object-contain"}`}
          />
        ) : (
          <span className="text-[10px] font-mono font-semibold">
            {item.fallbackInitials || item.name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <div className="flex flex-col text-left">
        <span className="text-xs font-semibold text-ink tracking-tight whitespace-nowrap">
          {item.name}
        </span>
        {item.subtitle && (
          <span className="text-xs text-muted font-mono whitespace-nowrap">
            {item.subtitle}
          </span>
        )}
      </div>
    </div>
  );
};

const TrustedByMarquee = () => {
  const section = useRef(null);
  const nearby = useInView(section, { margin: "450px", once: true });
  const visible = useInView(section);
  const [paused, setPaused] = useState(false);
  const ToggleIcon = paused ? Play : Pause;
  return (
    <section
      ref={section}
      data-marquee-active={visible && !paused}
      aria-label="Organizations and universities represented by contributors"
      className="py-10 border-y border-hairline bg-paper overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <p className="text-xs font-mono font-medium text-muted tracking-wider uppercase text-center">
          Used by students and contributors across
        </p>
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          className="motion-reduce:hidden inline-flex items-center gap-1.5 px-3 py-2 bg-surface border border-line text-subtle text-xs font-medium rounded-[10px] hover:text-ink hover:border-edge transition-colors cursor-pointer"
        >
          <ToggleIcon aria-hidden="true" className="w-3.5 h-3.5" />
          {paused ? "Resume" : "Pause"}
          <span className="sr-only"> scrolling logos</span>
        </button>
      </div>

      <div className="relative w-full overflow-hidden marquee-mask min-h-14 py-1">
        <div className="animate-marquee-left pause-hover">
          {[...COMPANIES, ...COMPANIES].map((company, idx) => (
            <div key={`comp-${idx}`} aria-hidden={idx >= COMPANIES.length}>
              {nearby && <LogoCard item={company} />}
            </div>
          ))}
        </div>
      </div>

      <div className="relative w-full overflow-hidden marquee-mask min-h-14 py-1 mt-2">
        <div className="animate-marquee-right pause-hover">
          {[...UNIVERSITIES, ...UNIVERSITIES].map((uni, idx) => (
            <div key={`uni-${idx}`} aria-hidden={idx >= UNIVERSITIES.length}>
              {nearby && <LogoCard item={uni} />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default TrustedByMarquee;

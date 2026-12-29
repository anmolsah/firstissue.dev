import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { usePageVisible } from "../hooks/useInView";
import { Pixel, Scene } from "./Valley";
import "./contributionJourney.css";

const stops = [
  {
    title: "Find your issue",
    copy: "Browse active repositories or let Smart Match suggest issues based on the languages you use.",
    label: "Try Smart Match",
    to: "/explore?tab=smart",
  },
  {
    title: "Make a change",
    copy: "Open the Contribution Kit for setup commands and files to check. Ask FirstMate when you get stuck.",
    label: "Ask FirstMate",
    to: "/firstmate",
  },
  {
    title: "Open a pull request",
    copy: "Share your changes with the maintainer. Follow your pull request and review progress from Status.",
    label: "View contribution status",
    to: "/status",
  },
  {
    title: "Celebrate the merge",
    copy: "Once your pull request is merged, sync your GitHub activity to see your badges and verified work.",
    label: "View proof of work",
    to: "/profile",
  },
];

export default function TimelineFeatures() {
  const section = useRef(null);
  const [step, setStep] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(false);
  const stop = stops[step];

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setReducedMotion(motion.matches);
    syncMotion();
    motion.addEventListener("change", syncMotion);
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return () => motion.removeEventListener("change", syncMotion);
    }
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.25 },
    );
    observer.observe(section.current);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", syncMotion);
    };
  }, []);

  const pageVisible = usePageVisible();
  const moving = pageVisible && visible && !reducedMotion;
  useEffect(() => {
    if (!moving) return;
    // Restart the interval on manual selection so each step gets a full turn.
    const timer = setTimeout(() => setStep((step + 1) % stops.length), 5500);
    return () => clearTimeout(timer);
  }, [moving, step]);

  return (
    <section
      id="how-it-works"
      ref={section}
      aria-labelledby="journey-heading"
      className="journey"
      data-moving={moving}
    >
      <Scene pause scene="land" />
      <div className="valley-wrap journey-content">
        <div className="journey-text">
          <p className="text-action uppercase tracking-widest font-mono text-xs">
            How it works
          </p>
          <h2
            id="journey-heading"
            className="text-3xl sm:text-5xl font-bold mt-3"
          >
            From first issue to first merge
          </h2>
          <div
            className="journey-steps"
            role="group"
            aria-label="Contribution steps"
          >
            {stops.map((item, i) => (
              <button
                key={item.title}
                type="button"
                aria-pressed={i === step}
                aria-label={`Step ${i + 1}: ${item.title}`}
                onClick={() => setStep(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div aria-live={reducedMotion ? "polite" : "off"}>
            <div className="journey-caption" key={step}>
              <h3 className="text-2xl font-bold">{stop.title}</h3>
              <p className="mt-2 mb-4 leading-relaxed">{stop.copy}</p>
              <Link
                to={stop.to}
                className="inline-flex gap-2 items-center text-action font-bold hover:underline"
              >
                {stop.label}
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </div>
        <div className="journey-map" aria-hidden="true">
          <svg
            viewBox="0 0 400 250"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            <path
              d="M30 194 Q75 117 142 139 T252 102 T365 60"
              stroke="#123e40"
              strokeWidth="6"
              fill="none"
              strokeDasharray="5 9"
            />
            <path
              d="M30 194 Q75 117 142 139 T252 102 T365 60"
              stroke="#fff5be"
              strokeWidth="3"
              fill="none"
              strokeDasharray="5 9"
            />
          </svg>
          {stops.map((item, i) => (
            <div
              key={item.title}
              className="journey-point"
              data-visited={step >= i}
            >
              {i + 1}
            </div>
          ))}
          <div className="journey-flight" data-step={step}>
            <Pixel name="balloon" />
          </div>
          <Pixel name="cabin" />
          <Pixel name="star" cls="sh2" />
        </div>
      </div>
    </section>
  );
}

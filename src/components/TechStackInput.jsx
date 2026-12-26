import React, { useState, useEffect, useRef } from "react";
import { X, Plus } from "lucide-react";

const TECH_SUGGESTIONS = [
  "React", "Next.js", "Vue", "Nuxt", "Angular", "Svelte", "SvelteKit",
  "JavaScript", "TypeScript", "Node.js", "Express", "Fastify", "NestJS",
  "HTML", "CSS",
  "Python", "Django", "Flask", "FastAPI",
  "Java", "Spring Boot", "Kotlin",
  "Go", "Rust", "C++", "C#", ".NET",
  "Ruby", "Rails", "PHP", "Laravel",
  "Swift", "React Native", "Flutter", "Dart",
  "Tailwind CSS", "Bootstrap", "Sass",
  "GraphQL", "REST API", "tRPC",
  "PostgreSQL", "MongoDB", "MySQL", "Redis", "Supabase", "Firebase",
  "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Vercel",
  "Git", "CI/CD", "Linux",
  "Machine Learning", "TensorFlow", "PyTorch",
  "Cloudflare",
];

const TechStackInput = ({
  id = "tech-stack-input",
  label = "Tech Stack",
  helperText = "Add languages or frameworks to improve SmartMatch issue recommendations.",
  placeholder = "e.g., React, Node.js, Python...",
  value = [],
  onChange,
  showQuickAdd = true,
}) => {
  const [inputValue, setInputValue] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef(null);
  const containerRef = useRef(null);

  const filteredSuggestions = TECH_SUGGESTIONS.filter(
    (tech) =>
      tech.toLowerCase().includes(inputValue.toLowerCase()) &&
      !value.includes(tech)
  ).slice(0, 8);

  const addTag = (tag) => {
    const trimmed = tag.trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setInputValue("");
    setShowSuggestions(false);
    inputRef.current?.focus();
  };

  const removeTag = (tagToRemove) => {
    onChange(value.filter((t) => t !== tagToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const cleaned = inputValue.replace(/,/g, "").trim();
      if (cleaned) {
        const match = filteredSuggestions.find(
          (s) => s.toLowerCase() === cleaned.toLowerCase()
        );
        addTag(match || cleaned);
      }
    } else if (e.key === "Backspace" && !inputValue && value.length > 0) {
      removeTag(value[value.length - 1]);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label
          htmlFor={id}
          className="block text-xs font-semibold text-subtle uppercase tracking-wider mb-1.5"
        >
          {label}
        </label>
      )}
      {helperText && (
        <p className="text-xs text-muted mb-2">{helperText}</p>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 bg-tint text-ink border border-line rounded-[10px] text-xs font-mono"
            >
              <span className="min-w-0 wrap-anywhere">{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove ${tag}`}
                className="shrink-0 p-0.5 hover:bg-wash rounded-[10px] transition-colors text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative flex items-center gap-2">
        <input
          id={id}
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setShowSuggestions(true);
          }}
          onFocus={() => setShowSuggestions(true)}
          onKeyDown={handleKeyDown}
          placeholder={value.length === 0 ? placeholder : "Add technology (press Enter)..."}
          className="w-full px-3 py-2 bg-well border border-line rounded-[10px] text-ink placeholder-muted focus:outline-none focus:border-action transition-colors text-xs"
        />
        {inputValue.trim() && (
          <button
            type="button"
            onClick={() => addTag(inputValue.replace(/,/g, "").trim())}
            className="px-3 py-2 bg-tint hover:bg-wash border border-line text-action rounded-[10px] text-xs font-mono font-semibold shrink-0 transition-colors cursor-pointer"
          >
            + Add
          </button>
        )}
      </div>

      {showSuggestions && inputValue && filteredSuggestions.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-tint border border-line rounded-[10px] shadow-xl overflow-hidden max-h-48 overflow-y-auto">
          {filteredSuggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addTag(suggestion)}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-subtle hover:bg-wash hover:text-ink transition-colors text-left cursor-pointer"
            >
              <Plus className="w-3 h-3 text-action shrink-0" />
              {suggestion}
            </button>
          ))}
        </div>
      )}

      {showQuickAdd && value.length === 0 && !inputValue && (
        <div className="mt-2.5">
          <p className="text-xs text-muted mb-1.5 font-mono">Quick add:</p>
          <div className="flex flex-wrap gap-1.5">
            {["React", "TypeScript", "Node.js", "Python", "Next.js", "Tailwind CSS"].map((tech) => (
              <button
                key={tech}
                type="button"
                onClick={() => addTag(tech)}
                className="px-2.5 py-1 text-xs bg-surface border border-line text-subtle hover:bg-wash hover:text-ink rounded-[10px] transition-colors cursor-pointer"
              >
                + {tech}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default TechStackInput;

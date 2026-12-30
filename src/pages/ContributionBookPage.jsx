import { Panorama } from "../components/Valley";
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import AppSidebar from "../components/AppSidebar";
import MobileBottomNav from "../components/MobileBottomNav";
import BrandMark from "../components/BrandMark";
import {
  GitFork,
  Terminal,
  GitBranch,
  FileCode2,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Sprout,
  HelpCircle,
  ShieldCheck,
  Clock,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  buildContributorSnippet,
  createPreviewContributorId,
} from "../utils/contributorSnippet";

const ContributionBookPage = () => {
  const { user } = useAuth();

  const initialUsername = user?.user_metadata?.user_name || "";
  const [username, setUsername] = useState(initialUsername || "your-username");
  const [fullName, setFullName] = useState(user?.user_metadata?.full_name || "Your Full Name");
  const [personalMessage, setPersonalMessage] = useState(
    "Excited to make my first open source contribution."
  );
  const [copiedIndex, setCopiedIndex] = useState(null);
  // Created once per visit so the ID in the preview matches the copied snippet.
  const [previewContributorId] = useState(() => createPreviewContributorId());

  const cleanUsername = username.trim() || "your-username";
  const repoUrl = "https://github.com/anmolsah/firstissue.dev";

  const copyToClipboard = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    toast.success("Command copied to clipboard!");
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const currentDate = new Date().toISOString().split("T")[0];

  const jsonSnippet = buildContributorSnippet({
    id: previewContributorId,
    name: fullName,
    github: cleanUsername,
    message: personalMessage,
    joinedAt: currentDate,
  });

  return (
    <div className="flex bg-paper min-h-screen text-ink font-sans">
      <AppSidebar />

      <main className="flex-1 min-w-0 pb-20 lg:pb-0">
        {/* Sticky Top Workspace Header */}
        <header className="h-14 sm:h-16 border-b border-hairline bg-paper/95 backdrop-blur-sm sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              className="lg:hidden shrink-0"
              aria-label="FirstIssue.dev home"
            >
              <BrandMark size="sm" />
            </Link>
            <Sprout className="w-4 h-4 text-action shrink-0 hidden sm:inline-block" />
            <span className="text-sm sm:text-base font-bold text-ink tracking-tight truncate">
              Contribution Book
            </span>
            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-[10px] border border-line bg-surface text-[11px] font-mono text-subtle">
              Contribution Tree Guide
            </span>
          </div>

          <a
            href={repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-surface hover:bg-tint border border-line hover:border-edge rounded-[10px] transition-colors shrink-0"
          >
            <span>Open Repository</span>
            <ExternalLink className="w-3.5 h-3.5 text-subtle" />
          </a>
        </header>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          {/* Hero Header */}
          <div className="mb-10">
            <Panorama kind="cabin" cls="mb-6"><h1>The Contribution Book</h1></Panorama>
          <p className="text-sm sm:text-base text-subtle leading-relaxed max-w-[60ch] text-pretty">
            Follow seven exact git steps to fork this repository, add your developer card to{" "}
            <code className="font-mono text-xs text-ink bg-surface px-1.5 py-0.5 rounded-[10px] border border-hairline">
              src/data/contributors.json
            </code>
            , and appear on the{" "}
            <Link to="/#user-count-section" className="text-action hover:underline">
              Contribution Tree
            </Link>
            .
          </p>

          <div className="flex flex-wrap items-center gap-2.5 mt-5 text-xs text-subtle">
            <span className="px-2.5 py-1 bg-surface border border-line rounded-[10px] flex items-center gap-1.5 font-mono">
              <ShieldCheck className="w-3.5 h-3.5 text-positive" />
              Beginner friendly
            </span>
            <span className="px-2.5 py-1 bg-surface border border-line rounded-[10px] flex items-center gap-1.5 font-mono">
              <Clock className="w-3.5 h-3.5 text-action" />
              Takes ~5 min
            </span>
            <span className="px-2.5 py-1 bg-surface border border-line rounded-[10px] flex items-center gap-1.5 font-mono">
              <Sprout className="w-3.5 h-3.5 text-positive" />
              Unlocks First Leaf badge
            </span>
          </div>
        </div>

        {/* Dynamic Personalization Box */}
        <div className="bg-surface border border-line rounded-[10px] p-5 mb-10">
          <div className="flex items-center gap-2 mb-2 text-xs font-mono font-semibold text-ink uppercase tracking-wider">
            <Terminal className="w-4 h-4 text-action" />
            Personalize Your Git Commands
          </div>
          <p className="text-xs sm:text-sm text-subtle mb-4 max-w-[60ch] text-pretty">
            Enter your GitHub handle once below. Every shell command and JSON snippet updates automatically.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cb-github-username"
                className="block text-xs font-medium text-subtle mb-1.5"
              >
                GitHub Username
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted font-mono">
                  @
                </span>
                <input
                  id="cb-github-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9-_]/g, ""))}
                  placeholder="e.g. torvalds"
                  className="w-full pl-7 pr-3 py-2 text-sm bg-well border border-line rounded-[10px] text-ink font-mono placeholder-muted focus:outline-none focus:border-action transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cb-full-name"
                className="block text-xs font-medium text-subtle mb-1.5"
              >
                Display Name
              </label>
              <input
                id="cb-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ada Lovelace"
                className="w-full px-3 py-2 text-sm bg-well border border-line rounded-[10px] text-ink placeholder-muted focus:outline-none focus:border-action transition-colors"
              />
            </div>
          </div>
        </div>

        {/* 7 Step Walkthrough */}
        <div className="divide-y divide-hairline border-t border-hairline">
          {/* Step 1: Fork */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                1
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                    <GitFork className="w-4 h-4 text-action shrink-0" />
                    <span>Fork the Repository</span>
                  </h2>
                  <a
                    href={`${repoUrl}/fork`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-tint hover:bg-wash border border-line hover:border-edge rounded-[10px] transition-colors self-start sm:self-auto"
                  >
                    <span>Fork on GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5 text-subtle" />
                  </a>
                </div>
                <p className="text-sm text-subtle leading-relaxed max-w-[60ch] text-pretty">
                  Forking creates a writable copy of <strong className="text-ink">firstissue.dev</strong> under your personal GitHub account.
                </p>
              </div>
            </div>
          </div>

          {/* Step 2: Clone */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                2
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-ink flex items-center gap-2 mb-2">
                  <Terminal className="w-4 h-4 text-subtle shrink-0" />
                  <span>Clone your fork locally</span>
                </h2>
                <p className="text-sm text-subtle mb-3 leading-relaxed max-w-[60ch] text-pretty">
                  Open your terminal and clone your fork into a local working directory:
                </p>

                <div className="relative bg-surface border border-line rounded-[10px] p-3.5 font-mono text-xs text-ink">
                  <button
                    type="button"
                    aria-label="Copy clone command"
                    onClick={() =>
                      copyToClipboard(
                        `git clone https://github.com/${cleanUsername}/firstissue.dev.git\ncd firstissue.dev`,
                        2
                      )
                    }
                    className="absolute right-2.5 top-2.5 p-1.5 rounded-[10px] bg-well hover:bg-wash border border-line text-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    {copiedIndex === 2 ? (
                      <Check className="w-3.5 h-3.5 text-positive" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <div className="overflow-x-auto pr-10 space-y-1">
                    <div className="text-muted select-none"># Clone your fork</div>
                    <div className="text-positive whitespace-nowrap">
                      git clone https://github.com/{cleanUsername}/firstissue.dev.git
                    </div>
                    <div className="text-muted select-none pt-1"># Enter directory</div>
                    <div className="text-ink whitespace-nowrap">cd firstissue.dev</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: Branch */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                3
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-ink flex items-center gap-2 mb-2">
                  <GitBranch className="w-4 h-4 text-action shrink-0" />
                  <span>Create a feature branch</span>
                </h2>
                <p className="text-sm text-subtle mb-3 leading-relaxed max-w-[60ch] text-pretty">
                  Keep changes isolated from <code className="text-ink font-mono text-xs">main</code> on a dedicated branch:
                </p>

                <div className="relative bg-surface border border-line rounded-[10px] p-3.5 font-mono text-xs">
                  <button
                    type="button"
                    aria-label="Copy branch command"
                    onClick={() => copyToClipboard(`git switch -c add-${cleanUsername}`, 3)}
                    className="absolute right-2.5 top-2.5 p-1.5 rounded-[10px] bg-well hover:bg-wash border border-line text-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    {copiedIndex === 3 ? (
                      <Check className="w-3.5 h-3.5 text-positive" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <div className="overflow-x-auto pr-10">
                    <div className="text-action whitespace-nowrap">git switch -c add-{cleanUsername}</div>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted">
                  Older Git versions: <code className="text-subtle">git checkout -b add-{cleanUsername}</code>
                </p>
              </div>
            </div>
          </div>

          {/* Step 4: Edit contributors.json */}
          <div className="py-6 overflow-hidden">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                4
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-ink flex flex-wrap items-center gap-1.5 mb-2">
                  <FileCode2 className="w-4 h-4 text-warning shrink-0" />
                  <span>Add your entry to</span>
                  <code className="text-xs bg-surface px-1.5 py-0.5 rounded-[10px] border border-hairline text-warning font-mono break-all">
                    src/data/contributors.json
                  </code>
                </h2>
                <p className="text-sm text-subtle mb-3 leading-relaxed max-w-[60ch] text-pretty">
                  Open <strong className="text-ink">src/data/contributors.json</strong>, customize your quote below, and append the JSON object to the array:
                </p>

                <div className="mb-3">
                  <label
                    htmlFor="cb-personal-message"
                    className="block text-xs font-medium text-subtle mb-1.5"
                  >
                    Contributor Message
                  </label>
                  <input
                    id="cb-personal-message"
                    type="text"
                    value={personalMessage}
                    onChange={(e) => setPersonalMessage(e.target.value)}
                    placeholder="e.g. My first PR — hello open source"
                    className="w-full px-3 py-2 text-sm bg-well border border-line rounded-[10px] text-ink placeholder-muted focus:outline-none focus:border-action transition-colors"
                  />
                </div>

                <div className="w-full rounded-[10px] border border-line bg-surface overflow-hidden">
                  <div className="flex items-center justify-between px-3.5 py-2 bg-tint border-b border-hairline text-xs font-mono text-subtle">
                    <div className="flex items-center gap-2 truncate">
                      <span className="w-2 h-2 rounded-full bg-positive shrink-0" />
                      <span className="truncate text-ink">src/data/contributors.json</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(jsonSnippet, 4)}
                      className="px-2.5 py-1 rounded-[10px] bg-well hover:bg-wash border border-line text-ink transition-colors flex items-center gap-1.5 shrink-0 text-xs cursor-pointer"
                    >
                      {copiedIndex === 4 ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-positive" />
                          <span className="text-positive">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy snippet</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="p-3.5 overflow-x-auto bg-well">
                    <pre className="text-xs text-positive font-mono whitespace-pre leading-relaxed">
                      {jsonSnippet}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 5: Commit */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                5
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-ink flex items-center gap-2 mb-2">
                  <CheckCircle2 className="w-4 h-4 text-positive shrink-0" />
                  <span>Stage and commit your change</span>
                </h2>
                <p className="text-sm text-subtle mb-3 leading-relaxed max-w-[60ch] text-pretty">
                  Stage <code className="text-ink font-mono text-xs">contributors.json</code> and commit with a Conventional Commit message:
                </p>

                <div className="relative bg-surface border border-line rounded-[10px] p-3.5 font-mono text-xs">
                  <button
                    type="button"
                    aria-label="Copy commit commands"
                    onClick={() =>
                      copyToClipboard(
                        `git add src/data/contributors.json\ngit commit -m "feat(community): add ${cleanUsername} to contribution tree"`,
                        5
                      )
                    }
                    className="absolute right-2.5 top-2.5 p-1.5 rounded-[10px] bg-well hover:bg-wash border border-line text-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    {copiedIndex === 5 ? (
                      <Check className="w-3.5 h-3.5 text-positive" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <div className="overflow-x-auto pr-10 space-y-1">
                    <div className="text-ink whitespace-nowrap">git add src/data/contributors.json</div>
                    <div className="text-positive whitespace-nowrap">
                      git commit -m &quot;feat(community): add {cleanUsername} to contribution tree&quot;
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 6: Push */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-surface border border-line text-action font-mono font-semibold text-sm flex items-center justify-center shrink-0 tabular-nums">
                6
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-base font-semibold text-ink flex items-center gap-2 mb-2">
                  <Terminal className="w-4 h-4 text-subtle shrink-0" />
                  <span>Push your branch to GitHub</span>
                </h2>
                <p className="text-sm text-subtle mb-3 leading-relaxed max-w-[60ch] text-pretty">
                  Push the new branch upstream to your fork:
                </p>

                <div className="relative bg-surface border border-line rounded-[10px] p-3.5 font-mono text-xs">
                  <button
                    type="button"
                    aria-label="Copy push command"
                    onClick={() => copyToClipboard(`git push -u origin add-${cleanUsername}`, 6)}
                    className="absolute right-2.5 top-2.5 p-1.5 rounded-[10px] bg-well hover:bg-wash border border-line text-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    {copiedIndex === 6 ? (
                      <Check className="w-3.5 h-3.5 text-positive" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <div className="overflow-x-auto pr-10">
                    <div className="text-action whitespace-nowrap">git push -u origin add-{cleanUsername}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 7: Submit PR */}
          <div className="py-6">
            <div className="flex items-start gap-4">
              <div className="w-8 h-8 rounded-[10px] bg-action text-on-action font-mono font-bold text-sm flex items-center justify-center shrink-0 tabular-nums">
                7
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2">
                  <h2 className="text-base font-semibold text-ink flex items-center gap-2">
                    <Sprout className="w-4 h-4 text-positive shrink-0" />
                    <span>Open your Pull Request</span>
                  </h2>
                  <a
                    href={`${repoUrl}/compare`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-action bg-action hover:bg-action-hover rounded-[10px] transition-colors self-start sm:self-auto shrink-0"
                  >
                    <span>Open Pull Request</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <p className="text-sm text-subtle leading-relaxed max-w-[60ch] text-pretty">
                  Click <strong className="text-ink">Compare &amp; pull request</strong> on GitHub, title it{" "}
                  <code className="text-action font-mono text-xs">
                    &quot;Add @{cleanUsername} to Contribution Tree&quot;
                  </code>
                  , and submit. Once merged, your node appears on the live Contribution Tree.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Live Leaf Preview */}
        <div className="mt-8 pt-8 border-t border-hairline text-center">
          <p className="text-sm text-subtle mb-5">
            Preview of your contributor card after your PR merges:
          </p>

          <div className="bg-surface border border-line rounded-[10px] p-5 text-left max-w-sm w-full mx-auto">
            <div className="flex items-start gap-3 mb-3">
              <div className="relative">
                <img loading="lazy" decoding="async"
                  src={`https://github.com/${cleanUsername}.png?size=144`}
                  alt={fullName}
                  className="w-12 h-12 rounded-[10px] object-cover bg-well"
                  onError={(e) => {
                    e.target.src = `https://avatar.vercel.sh/${cleanUsername}`;
                  }}
                />
                <div className="absolute -bottom-1 -right-1 bg-surface border border-positive/50 rounded-[10px] p-0.5 text-positive">
                  <Sprout className="w-3 h-3" />
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-semibold text-ink truncate">{fullName}</h2>
                <p className="text-xs text-action font-mono">@{cleanUsername}</p>
                <p className="text-xs text-muted font-mono mt-0.5 tabular-nums">Joined {currentDate}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-hairline text-xs text-subtle">
              &ldquo;{personalMessage}&rdquo;
            </div>
          </div>
        </div>

        {/* FAQ */}
        <div className="mt-10 border-t border-hairline pt-8">
          <h2 className="text-lg font-semibold text-ink mb-4 flex items-center gap-2 text-balance">
            <HelpCircle className="w-4 h-4 text-action" />
            Common Questions
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-subtle">
            <div className="bg-surface border border-line p-4 rounded-[10px]">
              <h3 className="font-semibold text-ink mb-1.5">
                Git asks for credentials or rejects HTTPS push
              </h3>
              <p className="text-xs text-subtle leading-relaxed text-pretty">
                GitHub requires an SSH key or Personal Access Token for git push. Follow GitHub&apos;s guide on{" "}
                <a
                  href="https://docs.github.com/en/authentication/connecting-to-github-with-ssh"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-action hover:underline"
                >
                  connecting with SSH
                </a>
                .
              </p>
            </div>

            <div className="bg-surface border border-line p-4 rounded-[10px]">
              <h3 className="font-semibold text-ink mb-1.5">
                When does my leaf appear on the Contribution Tree?
              </h3>
              <p className="text-xs text-subtle leading-relaxed text-pretty">
                As soon as a maintainer merges your pull request into main, production rebuilds automatically and renders your node live.
              </p>
            </div>
          </div>
        </div>
        </div>
      </main>

      <MobileBottomNav />
    </div>
  );
};

export default ContributionBookPage;

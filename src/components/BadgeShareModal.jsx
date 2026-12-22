import { useLayoutEffect, useRef, useState } from 'react';
import { X, Download, Share2, Twitter, Linkedin, Facebook, Link as LinkIcon, Check } from 'lucide-react';
import { TwitterShareButton, LinkedinShareButton, FacebookShareButton } from 'react-share';
import { downloadBadgePng } from '../utils/downloadBadge';
import { ownerCredential, verificationUrl, isVerificationId } from '../services/badgeCredentials';
import BadgeImage from './BadgeImage';

// Native modal dialogs keep only the top layer interactive, even across a portal.
export function BadgeDialog({ children, className, onDismiss, ...props }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    // Browsers can otherwise focus the scrolling panel before its close button.
    dialog.querySelector('button').focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (document.activeElement === document.body && trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  function wrapTab(event) {
    const dialog = event.currentTarget;
    if (event.key !== 'Tab' || !dialog.contains(event.target)) return;
    const controls = dialog.querySelectorAll('button:enabled, a[href]');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.target.tabIndex < 0 || event.target === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }

  return (
    <dialog
      {...props}
      ref={ref}
      className={`m-0 h-full w-full max-h-none max-w-none border-0 text-inherit backdrop:bg-transparent ${className}`}
      onKeyDown={wrapTab}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      }}
    >
      {children}
    </dialog>
  );
}

const BadgeShareModal = ({ badge, onClose, credential }) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [readmeFormat, setReadmeFormat] = useState('markdown');
  const [downloading, setDownloading] = useState(false);

  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState(false);

  if (!credential?.earned || credential.badge_id !== badge.id ||
      !isVerificationId(credential.verification_id) || !credential.username) return null;
  const { username, verification_id: id } = credential;
  const badgeUrl = verificationUrl(id);
  async function revoke() {
    if (!window.confirm('Revoke this link? Existing posts and PNGs will no longer verify.')) return;
    setRevoking(true);
    try {
      await ownerCredential(badge.id, 'revoke', id);
      onClose();
    } catch {
      setError('Could not revoke your verification link. Try again.');
      setRevoking(false);
    }
  }
  const shareUrl = `${badgeUrl}?utm_source=badge&utm_medium=social`;
  const readmeUrl = `${badgeUrl}?utm_source=badge&utm_medium=readme`;
  const shareTitle = `I earned the "${badge.name}" badge on FirstIssue.dev`;
  const shareDescription = badge.description;
  const animatedBadgeUrl = `https://firstissue.dev${badge.image}`;

  const downloadBadge = async () => {
    if (downloading) return;
    setDownloading(true);

    try {
      await downloadBadgePng(badge, id);
    } catch {
      setError('Could not download this badge. Reopen the badge to check your access.');
    } finally {
      setDownloading(false);
    }
  };

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      setError('');
      return true;
    } catch {
      setError('Copy failed. Select and copy the text manually.');
      return false;
    }
  }

  const copyLink = async () => {
    if (!await copy(badgeUrl)) return;
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const getShieldsIOBadge = () => {
    const label = encodeURIComponent('FirstIssue.dev');
    const message = encodeURIComponent(badge.name);
    const color =
      {
        common: '8C929C',
        uncommon: '34D399',
        rare: '38BDF8',
        epic: 'F97316',
        legendary: 'F59E0B',
      }[badge.rarity] || '8C929C';

    return `https://img.shields.io/badge/${label}-${message}-${color}?style=for-the-badge&logo=github`;
  };

  const getSnippetText = () => {
    if (readmeFormat === 'markdown') {
      return `[![${badge.name}](${animatedBadgeUrl})](${readmeUrl})`;
    }
    if (readmeFormat === 'html') {
      return `<a href="${readmeUrl.replaceAll('&', '&amp;')}"><img src="${animatedBadgeUrl}" alt="${badge.name}" width="150" /></a>`;
    }
    return `[![${badge.name}](${getShieldsIOBadge()})](${readmeUrl})`;
  };

  const copyReadmeSnippet = async () => {
    if (!await copy(getSnippetText())) return;
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <BadgeDialog
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 overflow-y-auto"
      onDismiss={onClose}
      aria-labelledby="share-badge-modal-title"
    >
      <div className="relative w-full max-w-xl bg-[#141518] rounded-[4px] border border-[#2B2E36] overflow-hidden my-auto max-h-[90vh] overflow-y-auto shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute top-4 right-4 p-1.5 text-[#A8ADB6] hover:text-[#F4F4F0] hover:bg-[#1C1E23] rounded-[4px] transition-colors z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 border-b border-[#22242A] bg-[#0F0F0F]">
          <div className="flex items-center gap-3 pr-8">
            <div className="w-8 h-8 rounded-[4px] bg-[#17181B] border border-[#2B2E36] flex items-center justify-center text-[#DAFA9C]">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="share-badge-modal-title"
                className="text-xs font-mono font-semibold text-[#F4F4F0] uppercase tracking-wider"
              >
                Share verified badge
              </h2>
              <p className="text-xs text-[#A8ADB6] mt-0.5">
                {badge.name}{username && ` @${username}`}
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-5">
          <div
            className="bg-[#0F0F0F] rounded-[4px] border border-[#22242A] p-6 flex justify-center"
          >
            <div className="text-center min-w-0">
              <BadgeImage badge={badge} />
              <div className="mt-5 pt-3 border-t border-[#22242A]">
                {username && (
                  <p className="text-sm font-semibold text-[#F4F4F0]">Earned by @{username}</p>
                )}
                <p className="text-[#DAFA9C] text-[11px] font-mono uppercase tracking-wider mt-1">
                  FirstIssue.dev
                </p>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-mono text-[#A8ADB6] uppercase tracking-wider mb-2.5">
              Share to Social
            </h3>
            <div className="grid grid-cols-3 gap-2">
              <TwitterShareButton
                url={shareUrl}
                title={shareTitle}
                hashtags={['OpenSource', 'FirstIssueDev', 'GitHub']}
                className="w-full"
              >
                <div className="flex items-center justify-center gap-2 py-2.5 bg-[#0B0C0E] hover:bg-[#1C1E23] border border-[#2B2E36] rounded-[4px] transition-colors cursor-pointer text-xs font-semibold text-[#F4F4F0]">
                  <Twitter className="w-4 h-4 text-[#1DA1F2]" />
                  <span>X / Twitter</span>
                </div>
              </TwitterShareButton>

              <LinkedinShareButton
                url={shareUrl}
                title={shareTitle}
                summary={shareDescription}
                source="FirstIssue.dev"
                className="w-full"
              >
                <div className="flex items-center justify-center gap-2 py-2.5 bg-[#0B0C0E] hover:bg-[#1C1E23] border border-[#2B2E36] rounded-[4px] transition-colors cursor-pointer text-xs font-semibold text-[#F4F4F0]">
                  <Linkedin className="w-4 h-4 text-[#0A66C2]" />
                  <span>LinkedIn</span>
                </div>
              </LinkedinShareButton>

              <FacebookShareButton
                url={shareUrl}
                quote={shareTitle}
                hashtag="#OpenSource"
                className="w-full"
              >
                <div className="flex items-center justify-center gap-2 py-2.5 bg-[#0B0C0E] hover:bg-[#1C1E23] border border-[#2B2E36] rounded-[4px] transition-colors cursor-pointer text-xs font-semibold text-[#F4F4F0]">
                  <Facebook className="w-4 h-4 text-[#1877F2]" />
                  <span>Facebook</span>
                </div>
              </FacebookShareButton>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-mono text-[#A8ADB6] uppercase tracking-wider">
                  GitHub README Embed
                </h3>
                <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-mono bg-[#34D399]/10 text-[#34D399] border border-[#34D399]/30">
                  SVG
                </span>
              </div>
              <div className="flex items-center gap-1 bg-[#0B0C0E] p-0.5 rounded-[4px] border border-[#2B2E36]">
                {['markdown', 'html', 'shields'].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setReadmeFormat(fmt)}
                    className={`px-2 py-1 text-xs font-mono rounded-[4px] transition-colors capitalize ${
                      readmeFormat === fmt
                        ? 'bg-[#1C1E23] text-[#DAFA9C]'
                        : 'text-[#8C929C] hover:text-[#F4F4F0]'
                    }`}
                  >
                    {fmt === 'html' ? 'HTML' : fmt === 'shields' ? 'Shields' : 'Markdown'}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#0B0C0E] rounded-[4px] border border-[#22242A] p-3.5 flex flex-col items-center gap-3">
              <div className="w-full flex flex-col items-center justify-center py-2.5 bg-[#0F0F0F] rounded-[4px] border border-[#22242A]">
                {readmeFormat === 'shields' ? (
                  <img src={getShieldsIOBadge()} alt={badge.name} className="h-6 my-1" />
                ) : (
                  <img
                    src={badge.image}
                    alt={badge.name}
                    className="w-24 h-24 sm:w-28 sm:h-28"
                  />
                )}
              </div>

              <div className="flex items-center gap-2 w-full">
                <code className="flex-1 text-xs text-[#F4F4F0] bg-[#141518] px-2.5 py-2 rounded-[4px] border border-[#22242A] overflow-x-auto font-mono whitespace-nowrap">
                  {getSnippetText()}
                </code>
                <button
                  type="button"
                  onClick={copyReadmeSnippet}
                  className="flex items-center gap-1.5 px-3 py-2 bg-[#17181B] hover:bg-[#1C1E23] border border-[#2B2E36] hover:border-[#DAFA9C] text-[#DAFA9C] rounded-[4px] text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                  title="Copy snippet for GitHub README"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <LinkIcon className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <a className="block break-all text-xs text-[#DAFA9C] underline" href={badgeUrl}
            target="_blank" rel="noreferrer">{badgeUrl}</a>
          {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={downloadBadge}
              disabled={downloading || revoking}
              className="flex items-center justify-center gap-1.5 py-2.5 bg-[#0B0C0E] hover:bg-[#1C1E23] border border-[#2B2E36] text-[#F4F4F0] rounded-[4px] text-xs font-semibold disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Rendering...' : 'Download PNG'}
            </button>

            <button
              type="button"
              onClick={copyLink}
              className="flex items-center justify-center gap-1.5 py-2.5 bg-[#DAFA9C] hover:bg-[#C7F275] text-[#0F0F0F] rounded-[4px] text-xs font-semibold transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Link Copied
                </>
              ) : (
                <>
                  <LinkIcon className="w-3.5 h-3.5" />
                  Copy link
                </>
              )}
            </button>
          </div>
          <button type="button" onClick={revoke} disabled={revoking || downloading}
            className="w-full text-xs text-red-300 underline underline-offset-4">
            {revoking ? 'Revoking…' : 'Revoke verification link'}
          </button>
        </div>
      </div>
    </BadgeDialog>
  );
};

export default BadgeShareModal;

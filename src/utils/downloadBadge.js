import { ownerCredential, verificationUrl } from '../services/badgeCredentials';

// Render at a fixed size so mobile and desktop users get the same artwork.
// Use the decoded SVG directly, without reading stylesheets or exporting page content.
export async function downloadBadgePng(badge, verificationId) {
  const { username, verification_id } = await ownerCredential(badge.id, 'download', verificationId);
  const pin = new Image();
  pin.src = badge.image;
  await pin.decode();

  const card = document.createElement('canvas');
  card.width = 1080;
  card.height = 1200;
  const ctx = card.getContext('2d');
  ctx.fillStyle = '#101115';
  ctx.fillRect(0, 0, card.width, card.height);
  ctx.strokeStyle = '#30343e';
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, 1016, 1136);

  ctx.drawImage(pin, 190, 66, 700, 700);
  ctx.textAlign = 'center';
  const label = (text, y, font, color) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, 540, y, 910);
  };
  label(badge.name, 829, '700 68px "Host Grotesk", system-ui, sans-serif', '#f4f4f0');
  label(badge.rarity.toUpperCase(), 897, '600 32px monospace', '#b6bccb');
  ctx.fillStyle = '#30343e';
  ctx.fillRect(210, 952, 660, 3);
  label(`Earned by @${username}`, 1020, '500 38px system-ui, sans-serif', '#f4f4f0');
  label('FirstIssue.dev', 1083, '700 40px system-ui, sans-serif', '#dafa9c');
  label(verificationUrl(verification_id), 1135, '500 24px monospace', '#c4c9d6');
  const link = document.createElement('a');
  link.download = `firstissue-${badge.id}.png`;
  link.href = card.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}

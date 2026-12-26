import { UserRound } from "lucide-react";

export default function ContributorAvatar({ person }) {
  const github = "https://avatars.githubusercontent.com/" + encodeURIComponent(person.github) + "?size=120";
  const custom = person.avatar && !person.avatar.startsWith("https://github.com/");
  const src = custom ? person.avatar : github;
  return (
    <>
      <UserRound aria-hidden="true" size="52%" />
      <img key={src} src={src} alt="" width="60" height="60" loading="lazy"
        decoding="async" draggable={false} referrerPolicy="no-referrer"
        onError={({ currentTarget: image }) => {
          if (image.src !== github) image.src = github;
          else image.hidden = true;
        }} />
    </>
  );
}

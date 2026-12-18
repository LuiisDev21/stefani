import { useId, type ReactNode } from "react";
import { hiResArtwork } from "../../lib/artwork";
import { Cover } from "../ui/Cover";

interface Props {
  title: string;
  art?: string;
  navigation: ReactNode;
  actions: ReactNode;
}

// A static cut-metal halo, drawn in the component rather than downloaded.
const points = Array.from({ length: 84 }, (_, i) => {
  const spoke = Math.floor(i / 3);
  const angle = (spoke / 28 + ([.40, .5, .60][i % 3] - .5) / 28) * Math.PI * 2 - Math.PI / 2;
  const radius = i % 3 === 1 ? (spoke % 4 === 0 ? 108 : 104) : 88;
  return `${(112 + Math.cos(angle) * radius).toFixed(2)},${(112 + Math.sin(angle) * radius).toFixed(2)}`;
}).join(" ");

export function GagaSleeve({ title, art, navigation, actions }: Props) {
  const steel = useId();
  const rim = useId();
  return (
    <header className="collection-header gaga-sleeve" data-artist-spotlight="lady-gaga">
      <div className="collection-nav">{navigation}</div>
      <div className="gaga-layout">
        <div className="gaga-portrait">
          <svg viewBox="0 0 224 224" aria-hidden="true" className="gaga-halo">
            <defs>
              <linearGradient id={steel} x1="0%" y1="0%" x2="85%" y2="100%">
                <stop stopColor="#3a2635" />
                <stop offset=".24" stopColor="#fff7fb" />
                <stop offset=".46" stopColor="#896777" />
                <stop offset=".68" stopColor="#42343f" />
                <stop offset=".86" stopColor="#ffe1eb" />
                <stop offset="1" stopColor="#80546d" />
              </linearGradient>
              <linearGradient id={rim} x1="0%" y1="0%" x2="90%" y2="100%">
                <stop stopColor="#fff0f6" />
                <stop offset=".32" stopColor="#e89bb9" />
                <stop offset=".58" stopColor="#6c284c" />
                <stop offset=".86" stopColor="#ffbedb" />
                <stop offset="1" stopColor="#f26ca7" />
              </linearGradient>
            </defs>
            <polygon points={points} fill={`url(#${steel})`} stroke="#4e3746" strokeWidth="1.2" />
            <circle cx="112" cy="112" r="88" fill="#21141f" stroke={`url(#${steel})`} strokeWidth="4" />
            <circle cx="112" cy="112" r="82" fill="none" stroke={`url(#${rim})`} strokeWidth="5" />
          </svg>
          <Cover title={title} src={hiResArtwork(art ?? "")} size={178} bordered={false}
            rounded="rounded-full" className="gaga-photo" />
        </div>
        <div className="gaga-credits">
          <p className="gaga-epithet">Mother Monster</p>
          <h1 className="gaga-title">{title}</h1>
          <p className="gaga-caption">Little Monsters <span aria-hidden="true">·</span> Put your paws up!</p>
          <div className="collection-actions gaga-actions">{actions}</div>
        </div>
      </div>
    </header>
  );
}

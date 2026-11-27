import { MapPin, TriangleAlert } from 'lucide-react';

interface HeroProps {
  cityName: string;
  onReport: () => void;
}

/** Page heading with the primary "report hazard" call to action. */
export default function Hero({ cityName, onReport }: HeroProps) {
  return (
    <div className="intro">
      <div>
        <div className="eyebrow">
          <MapPin size={14} aria-hidden="true" /> {cityName.toUpperCase()} / ENVIRONMENTAL MONITOR
        </div>
        <h1>
          Beat winter smog. <span>Breathe better together.</span>
        </h1>
        <p>
          A GenAI air-quality assistant for families and communities: low-emission daily routines, indoor air
          hacks and greener alternatives tailored to your city and lifestyle, with the impact of every choice
          explained.
        </p>
      </div>
      <button type="button" className="primary" onClick={onReport}>
        <TriangleAlert size={17} aria-hidden="true" /> Report local hazard
      </button>
    </div>
  );
}

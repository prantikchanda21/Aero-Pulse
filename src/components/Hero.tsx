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
          Breathe better. <span>Move smarter.</span>
        </h1>
        <p>Explore urban air, plan lower-exposure journeys and make informed outdoor decisions.</p>
      </div>
      <button type="button" className="primary" onClick={onReport}>
        <TriangleAlert size={17} aria-hidden="true" /> Report local hazard
      </button>
    </div>
  );
}

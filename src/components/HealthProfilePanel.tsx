import { Activity } from 'lucide-react';
import type { Profile } from '../types/airQuality';

interface HealthProfilePanelProps {
  profile: Profile;
  recommendation: string;
}

/** Personalised guidance for the selected health profile. */
export default function HealthProfilePanel({ profile, recommendation }: HealthProfilePanelProps) {
  return (
    <section className="panel" aria-labelledby="health-profile-title">
      <div className="eyebrow">
        <Activity size={15} aria-hidden="true" /> HEALTH PROFILE
      </div>
      <h2 id="health-profile-title">{profile}</h2>
      <p>{recommendation}</p>
      <small>Educational estimates, not medical advice. No route is guaranteed safe.</small>
    </section>
  );
}

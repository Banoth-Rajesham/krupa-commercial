import PublicPage from '../components/PublicPage';
import TechnicianRates from '../components/TechnicianRates';

// The rate card alone, for anyone who has no attendance link of their own.
export default function PublicRates() {
  return <PublicPage label="Rate card"><TechnicianRates /></PublicPage>;
}

import { readSamples } from '@/backend/samples';
import { Landing } from '@/frontend/landing/Landing';
import { EXAMPLE_REQUESTS } from '@/frontend/lib/exampleRequests';

export default async function Home() {
  return <Landing samples={await readSamples(EXAMPLE_REQUESTS)} />;
}

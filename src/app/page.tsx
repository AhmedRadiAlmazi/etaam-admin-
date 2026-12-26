import { LandingShowcase } from "@/components/LandingShowcase";
import { getLatestMobileRelease } from "@/lib/services/mobile-release.service";
import { getPublicImpactStats } from "@/lib/services/public-stats.service";

export const revalidate = 300;

export default async function HomePage() {
  const [latestRelease, impactStats] = await Promise.all([
    getLatestMobileRelease(),
    getPublicImpactStats(),
  ]);

  return (
    <LandingShowcase
      latestRelease={latestRelease}
      impactStats={impactStats}
    />
  );
}

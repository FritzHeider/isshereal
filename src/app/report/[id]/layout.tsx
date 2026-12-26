import type { Metadata } from 'next';
import { getVerifiedCreator } from '@/data/verified-creators';
import { SAMPLE_REPORTS } from '@/data/content';
import { getAuditFromEdgeCache } from '@/lib/audit-store';
import { formatPlatformName, platformFromReportId } from '@/lib/handle-parser';
import { cleanReportHandle } from '@/lib/report-data';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const rawId = decodeURIComponent(id || '');
  const cleanHandle = cleanReportHandle(rawId);
  const inferredPlatform = platformFromReportId(rawId);
  const platformName = inferredPlatform ? formatPlatformName(inferredPlatform) : undefined;

  const verified = getVerifiedCreator(cleanHandle, platformName);
  const sample = SAMPLE_REPORTS.find(
    (r) =>
      r.id.toLowerCase() === cleanHandle &&
      (!platformName || r.platform.toLowerCase() === platformName.toLowerCase()),
  );
  const cached =
    !verified && !sample && cleanHandle
      ? await getAuditFromEdgeCache(cleanHandle, platformName || 'Instagram')
      : null;

  const profile =
    platformName && sample && !verified ? sample : verified || sample || cached;

  const title = profile
    ? `Is @${cleanHandle} real? Real ${100 - profile.fakePct}%, fake ${profile.fakePct}%`
    : `Is @${cleanHandle} real?`;
  const description = profile
    ? `${profile.name}: an estimated ${100 - profile.fakePct}% of followers look real and ${profile.fakePct}% look fake. Audience score ${profile.score}/100. A score is evidence about an audience, not a verdict on a person.`
    : `Check @${cleanHandle}’s followers from public numbers: see how many look real and how many look fake.`;
  const og = profile
    ? `/api/og?handle=${encodeURIComponent(cleanHandle)}&score=${profile.score}&ghost=${profile.fakePct}`
    : `/api/og?handle=${encodeURIComponent(cleanHandle)}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://isshereal.com/report/${encodeURIComponent(rawId)}`,
      siteName: 'isshereal.com',
      images: [{ url: og, width: 1200, height: 630, alt: `Fake follower report for @${cleanHandle}` }],
      type: 'article',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [og],
    },
  };
}

export default function ReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}

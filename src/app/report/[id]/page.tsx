import { ReportView } from '@/components/report/ReportView';
import { normalizePlatform, platformFromReportId } from '@/lib/handle-parser';
import { cleanReportHandle, resolveReportWithCache } from '@/lib/report-data';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ handle?: string | string[]; platform?: string | string[] }>;
};

/**
 * Report route. Known profiles and recently edge-cached live reports are
 * resolved here so the full report ships in the first HTML response.
 */
export default async function ReportPage({ params, searchParams }: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const handleParam = Array.isArray(sp.handle) ? sp.handle[0] : sp.handle;
  const platformParam = Array.isArray(sp.platform) ? sp.platform[0] : sp.platform;
  const rawId = decodeURIComponent(id || '');
  const cleanHandle = cleanReportHandle(handleParam || rawId);
  const inferredPlatform = platformFromReportId(rawId);
  const platformHint = platformParam
    ? normalizePlatform(platformParam)
    : inferredPlatform ?? 'instagram';
  const knownPlatformHint = platformParam ? normalizePlatform(platformParam) : inferredPlatform;
  const initial = cleanHandle ? await resolveReportWithCache(cleanHandle, knownPlatformHint ?? platformHint) : null;
  return (
    <ReportView
      key={`${platformHint}:${cleanHandle}`}
      rawId={rawId}
      cleanHandle={cleanHandle}
      platformHint={platformHint}
      initial={initial}
    />
  );
}

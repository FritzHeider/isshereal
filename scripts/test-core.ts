import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectPlatformFromInput,
  formatPlatformName,
  normalizePlatform,
  parseProfileInput,
  platformFromReportId,
} from '../src/lib/handle-parser';
import { getVerifiedCreator } from '../src/data/verified-creators';
import { calculateProfileScore, formatCompactNumber, parseCount } from '../src/lib/audit-engine';

test('parseProfileInput handles URLs, paths, hyphens, and case sensitivity', () => {
  assert.deepEqual(parseProfileInput('https://www.youtube.com/c/Veritasium'), {
    handle: 'veritasium',
    platform: 'youtube',
    detectedPlatform: 'youtube',
  });
  assert.deepEqual(parseProfileInput('https://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA'), {
    handle: 'UCX6OQ3DkcsbYNE6H8uQQuVA',
    platform: 'youtube',
    detectedPlatform: 'youtube',
  });
  assert.deepEqual(parseProfileInput('https://www.youtube.com/@Linus-Tech-Tips'), {
    handle: 'linus-tech-tips',
    platform: 'youtube',
    detectedPlatform: 'youtube',
  });
  assert.deepEqual(parseProfileInput('https://x.com/elonmusk/status/123456'), {
    handle: 'elonmusk',
    platform: 'x',
    detectedPlatform: 'x',
  });
  assert.deepEqual(parseProfileInput('https://www.reddit.com/u/spez'), {
    handle: 'spez',
    platform: 'reddit',
    detectedPlatform: 'reddit',
  });
  assert.deepEqual(parseProfileInput('https://bsky.app/profile/bsky.app'), {
    handle: 'bsky.app',
    platform: 'bluesky',
    detectedPlatform: 'bluesky',
  });
  assert.deepEqual(parseProfileInput('bsky.app', 'bluesky'), {
    handle: 'bsky.app',
    platform: 'bluesky',
    detectedPlatform: 'bluesky',
  });
  assert.deepEqual(parseProfileInput('jay.bsky.social'), {
    handle: 'jay.bsky.social',
    platform: 'bluesky',
    detectedPlatform: 'bluesky',
  });
  assert.equal(parseProfileInput('https://www.instagram.com/p/C12345/').handle, '');
  assert.equal(parseProfileInput('https://www.instagram.com/stories/nasa/123/').handle, 'nasa');
  assert.equal(platformFromReportId('tiktok_dance.maya'), 'tiktok');
  assert.equal(platformFromReportId('ig_nike'), 'instagram');
  assert.equal(detectPlatformFromInput('https://bsky.app/profile/jay.bsky.team'), 'bluesky');
  assert.equal(formatPlatformName(normalizePlatform('twitter')), 'X');
  assert.equal(formatPlatformName(normalizePlatform('tiktok')), 'TikTok');
});

test('getVerifiedCreator avoids substring collisions and respects platform', () => {
  assert.equal(getVerifiedCreator('pineapple', 'Instagram'), null);
  assert.equal(getVerifiedCreator('nikeshoes_scam', 'Instagram'), null);
  assert.equal(getVerifiedCreator('mkbhd', 'Instagram'), null);
  assert.equal(getVerifiedCreator('mkbhd', 'YouTube')?.name, 'Marques Brownlee');
  assert.equal(getVerifiedCreator('cr7', 'Instagram')?.handle, '@cristiano');
});

test('calculateProfileScore handles unreached baselines, verified badges, and comment ratios', () => {
  const unreached = calculateProfileScore({
    platform: 'Instagram',
    handle: '@nobody',
    name: 'Nobody',
    followers: 0,
    following: 0,
    posts: 0,
    avatarUrl: '',
  });
  assert.equal(unreached.score, 0);
  assert.equal(unreached.isLive, false);
  assert.equal(unreached.needsVerification, true);
  assert.equal(unreached.verdict, 'Verification required');

  const verifiedBrand = calculateProfileScore({
    platform: 'Instagram',
    handle: '@redbull',
    name: 'Red Bull',
    followers: 34_784_868,
    following: 2151,
    posts: 12_000,
    avatarUrl: '',
    isVerified: true,
  });
  assert.ok(verifiedBrand.score >= 85);
  assert.equal(verifiedBrand.verdict, 'Looks real');

  const boughtLikes = calculateProfileScore({
    platform: 'Instagram',
    handle: '@botaccount_991122',
    name: 'Bot',
    followers: 50_000,
    following: 6_500,
    posts: 4,
    likes: 1000,
    comments: 1,
    avatarUrl: '',
  });
  assert.ok(boughtLikes.score < 30);
  assert.equal(boughtLikes.verdict, 'Almost all fake');
});

test('formatCompactNumber and parseCount handle edge rounding', () => {
  assert.equal(formatCompactNumber(4_350_000), '4.4M');
  assert.equal(parseCount('48.2K'), 48_200);
  assert.equal(parseCount('1.5M'), 1_500_000);
});

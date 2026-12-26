import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Home-screen icon: the isshereal magnifier (half solid lens = real, half hollow = fake). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', background: '#2457d6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="150" height="150" viewBox="0 0 64 64">
          <circle cx="27" cy="27" r="13.5" fill="none" stroke="#ffffff" strokeWidth="5" />
          <path d="M27 16.5a10.5 10.5 0 0 0 0 21z" fill="#ffffff" />
          <path d="M37.5 37.5L48 48" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" />
        </svg>
      </div>
    ),
    size,
  );
}

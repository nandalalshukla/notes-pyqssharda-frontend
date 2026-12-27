import type { NextConfig } from "next";

// The backend lives on a different registrable domain (Render), so calling
// it directly from the browser makes every auth cookie a third-party
// cookie. Safari (ITP), Firefox (Total Cookie Protection), Brave, and most
// in-app webviews (Instagram/TikTok/etc.) block or partition those by
// default — the backend's Set-Cookie on login is silently dropped, so the
// user appears logged in for that one response but every subsequent
// request has no cookie at all. Chrome/Edge desktop still allow third-party
// cookies today, which is why this only shows up on "some devices".
//
// Routing every API call through /api/proxy makes the browser's request
// same-origin (it only ever talks to the frontend's own domain); Next.js
// proxies it server-side to the real backend and relays the response
// (including Set-Cookie) back untouched. The cookie then lands as a normal
// first-party cookie, so no browser's cross-site cookie policy applies.
// app/api/proxy/[...path]/route.ts uses native fetch and the runtime backend
// origin, deriving the upstream Host header from that URL.

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  reactStrictMode: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  async redirects() {
    return [
      {
        source: "/library/explore",
        destination: "/library",
        permanent: true,
      },
      {
        source: "/library/dashboard",
        destination: "/dashboard",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "notes-pyqssharda.vercel.app" }],
        destination: "https://www.sharda.social/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "sharda.social" }],
        destination: "https://www.sharda.social/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    const preview = process.env.DEPLOY_ENV === "preview" || process.env.VERCEL_ENV === "preview" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
    return [
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      ...(preview ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }] : []),
    ];
  },
};

export default nextConfig;

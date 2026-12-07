/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  reactStrictMode: true,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
  },
  async rewrites() {
    const rawPublicUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
    const publicOrigin =
      rawPublicUrl && rawPublicUrl !== "/api/v1"
        ? rawPublicUrl.replace(/\/api\/v1$/, "")
        : "";
    const backendUrl = (
      process.env.BACKEND_INTERNAL_URL ||
      publicOrigin ||
      "https://doctorms.onrender.com"
    ).replace(/\/+$/, "");
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${backendUrl}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;

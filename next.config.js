// /** @type {import('next').NextConfig} */
// const nextConfig = {
//   async rewrites() {
//     return [
//       {
//         source: "/api/:path*",
//         destination: "http://localhost:3001/api/v1/:path*"
//       }
//     ];
//   }
// };
// module.exports = nextConfig;

/** @type {import("next").NextConfig} */
module.exports = {
  output: "standalone",
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb" // upload de imagens da loja online via server action
    }
  },
  eslint: {
    ignoreDuringBuilds: true
  },
  typescript: {
    ignoreBuildErrors: true
  }
};

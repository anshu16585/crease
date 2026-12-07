import type { NextConfig } from "next";
import { parseEnv } from "./src/lib/env";

// Checked here because an error thrown here stops the build or server.
// One thrown from instrumentation leaves it running and answering 500.
parseEnv(process.env);

const nextConfig: NextConfig = {
  images: {
    // Profile photos from Google sign-in; the database accepts no other host.
    remotePatterns: [{ protocol: "https", hostname: "*.googleusercontent.com" }],
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;

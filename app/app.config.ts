import type { ExpoConfig } from "expo/config";
if (process.env.SURF_HOSTED_BUILD === "1") {
  const endpoint = new URL(process.env.EXPO_PUBLIC_API_URL ?? "");
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    /^(localhost|127\.|0\.0\.0\.0|10\.0\.2\.2|\[::1\])/.test(
      endpoint.hostname,
    ) ||
    process.env.SURF_ALLOW_CLEARTEXT === "1"
  )
    throw new Error(
      "Hosted builds require an HTTPS Surf API and cleartext disabled.",
    );
}

const config: ExpoConfig = {
  name: "Solana Surf",
  slug: "solana-surf",
  scheme: "solanasurf",
  version: "0.1.0",
  icon: "./assets/solana-surf-icon.png",
  orientation: "portrait",
  userInterfaceStyle: "dark",
  android: {
    adaptiveIcon: {
      foregroundImage: "./assets/solana-surf-icon.png",
      backgroundColor: "#000000",
    },
    package: "com.solanasurf.app",
    ...(process.env.GOOGLE_SERVICES_JSON
      ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
      : {}),
  },
  plugins: [
    "./plugins/with-local-network.cjs",
    "expo-dev-client",
    "expo-secure-store",
    "expo-notifications",
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: process.env.SURF_ALLOW_CLEARTEXT === "1",
        },
      },
    ],
  ],
  extra: {
    eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || undefined },
  },
};
export default config;

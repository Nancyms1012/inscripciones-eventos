import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // EXPORT_ESTATICO=1 genera una copia estatica solo para pruebas visuales (sin rutas de servidor).
  ...(process.env.EXPORT_ESTATICO === "1" ? { output: "export" as const } : {}),
};

export default nextConfig;

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Inscripciones a eventos",
  description: "Inscripción en línea a carreras y eventos deportivos",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-gray-50">
        {children}
      </body>
    </html>
  );
}

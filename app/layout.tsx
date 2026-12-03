import "./style.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "AquaForecast · Reservoir intelligence",
  description: "KRS reservoir planning and prototype monitoring",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

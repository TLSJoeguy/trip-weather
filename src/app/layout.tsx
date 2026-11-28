import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wayweather — Trip weather, along the way",
  description: "Compare driving routes and hourly weather along your trip.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}

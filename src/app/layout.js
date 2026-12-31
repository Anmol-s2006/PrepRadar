import "./globals.css";

export const metadata = {
  title: "PrepRadar — Smart CBT Mock Tests & AI analysis",
  description: "Behavioral telemetry and AI analysis for competitive exam mocks and PYQs",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
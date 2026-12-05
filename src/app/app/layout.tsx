import type { Metadata } from "next";

/* صفحات داخلية للتطبيق — لا تُفهرس */
export const metadata: Metadata = {
  title: "BacZone",
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return children;
}

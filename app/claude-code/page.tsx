import type { Metadata } from "next";
import CodeApp from "@/components/CodeApp";

export const metadata: Metadata = {
  title: "Claude Code Wrapped — your last 30 days",
  description:
    "Turn your local Claude Code history into a Wrapped-style story of your last 30 days. Runs entirely in your browser.",
};

export default function Page() {
  return <CodeApp />;
}

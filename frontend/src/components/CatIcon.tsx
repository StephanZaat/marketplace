import { getCategoryIcon } from "../lib/categoryIcons";

export default function CatIcon({ name, className = "w-5 h-5" }: { name?: string | null; className?: string }) {
  const Icon = getCategoryIcon(name);
  return <Icon className={className} aria-hidden />;
}

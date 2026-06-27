import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { Link } from "wouter";

export function SiteHeader({ showNew = true }: { showNew?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="container flex h-16 items-center justify-between">
        <Link href="/" aria-label="Spearlo home" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1.5">
          <ThemeToggle />
          {showNew && (
            <Button asChild size="sm" className="gap-1.5">
              <Link href="/new">
                <Plus className="size-4" />
                New plan
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}

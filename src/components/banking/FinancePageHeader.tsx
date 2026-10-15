import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";

export default function FinancePageHeader({
  title,
  description,
  backHref,
  actions
}: {
  title: string;
  description?: string;
  backHref?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="finance-page-header">
      {backHref && (
        <Button asChild variant="outline" size="icon" className="absolute left-0 top-5 h-7 w-7">
          <Link href={backHref} aria-label="Voltar">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      )}
      <div className="finance-page-heading">
        <Header title={title} />
        {description && <p className="finance-muted finance-description">{description}</p>}
      </div>
      {actions && <div className="finance-row finance-header-actions">{actions}</div>}
    </header>
  );
}

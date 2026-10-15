import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import Aside from "@/components/Aside/Aside";
import "./finance.css";

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/auth/login");
  return (
    <div className="page-layout finance-layout">
      <nav className="aside-layout" aria-label="Menu principal">
        <Aside />
      </nav>
      <main className="main-layout finance-panel">
        <Link href="/register/customers" className="finance-link block mb-5 text-sm min-[1001px]:hidden">
          Voltar ao sistema
        </Link>
        {session.user.access_level === "administrator" ? (
          children
        ) : (
          <p role="alert">O financeiro está disponível apenas para administradores.</p>
        )}
      </main>
    </div>
  );
}

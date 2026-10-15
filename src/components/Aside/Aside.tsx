"use client";

import "./Aside.css";
import {
  menuItensCadastro,
  menuItensControle,
  menuItensFuncionarios,
  menuItensFinanceiro,
  menuItensGastos,
  menuItensLojaOnline,
  menuItensProducao,
  menuItensRecebimento
} from "./MenuItens";
import { signOut, useSession } from "next-auth/react";
import LogoPontalti from "../LogoPontalti/LogoPontalti";
import MenuHoverButton from "@/components/MenuHoverButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DollarSign,
  FileCog,
  Inbox,
  Landmark,
  LogOut,
  Package2,
  PanelLeftClose,
  PanelLeftOpen,
  SquarePlus,
  Store,
  Users
} from "lucide-react";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";
import { useSidebar } from "./SidebarProvider";

export default function Aside() {
  const { data: session, status } = useSession();
  const { collapsed, toggleSidebar } = useSidebar();
  const isAdmin = session?.user?.access_level === "administrator";
  const userName = session?.user?.name || "Usuário";
  const nameParts = userName.trim().split(/\s+/);
  const initials = `${nameParts[0][0]}${nameParts.length > 1 ? nameParts[nameParts.length - 1][0] : ""}`.toUpperCase();
  const toggleLabel = collapsed ? "Expandir menu lateral" : "Recolher menu lateral";
  const menus = [
    { name: "Cadastro", items: menuItensCadastro, icon: SquarePlus },
    { name: "Recebimento", items: menuItensRecebimento, icon: Inbox },
    { name: isAdmin ? "Funcionarios" : "Horas e Ferias", items: menuItensFuncionarios, icon: Users },
    { name: "Controle", items: menuItensControle, icon: FileCog },
    { name: "Producão", items: menuItensProducao, icon: Package2 },
    { name: "Gastos", items: menuItensGastos, icon: DollarSign },
    ...(isAdmin
      ? [
          { name: "Financeiro", items: menuItensFinanceiro, icon: Landmark },
          { name: "Loja Online", items: menuItensLojaOnline, icon: Store }
        ]
      : [])
  ];

  return (
    <aside className="factory-sidebar" data-collapsed={collapsed} aria-label="Menu principal">
      <div className="sidebar-heading">
        <div className="sidebar-brand" aria-label="Pontalti">
          <LogoPontalti />
          {!collapsed && <span className="sidebar-brand-name">Pontalti</span>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="sidebar-toggle"
          onClick={toggleSidebar}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={!collapsed}
          aria-controls="sidebar-menu"
        >
          {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
        </Button>
      </div>
      <div className="sidebar-menu" id="sidebar-menu">
        {!collapsed && <p className="sidebar-menu-caption">MENU</p>}
        {menus.map(({ name, items, icon: Icon }) => (
          <MenuHoverButton key={name} name={name} menuItens={items} collapsed={collapsed}>
            <Icon aria-hidden="true" />
          </MenuHoverButton>
        ))}
      </div>
      <div className="sidebar-footer">
        <div className="sidebar-profile">
          <Avatar title={userName} aria-label={userName}>
            <AvatarImage src={session?.user?.image || undefined} alt={userName} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          {!collapsed && (
            <div className="sidebar-profile-info">
              {status === "loading" ? (
                <>
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-36" />
                </>
              ) : (
                <>
                  <p className="sidebar-profile-name" title={userName}>
                    {userName}
                  </p>
                  <p className="sidebar-profile-email" title={session?.user?.email || undefined}>
                    {session?.user?.email}
                  </p>
                </>
              )}
            </div>
          )}
        </div>
        <Button
          className="sidebar-sign-out"
          variant={collapsed ? "ghost" : "outline"}
          size={collapsed ? "icon" : "default"}
          onClick={() => signOut()}
          aria-label="Sair"
          title={collapsed ? "Sair" : undefined}
        >
          {collapsed ? <LogOut size={20} aria-hidden="true" /> : "Sair"}
        </Button>
      </div>
    </aside>
  );
}

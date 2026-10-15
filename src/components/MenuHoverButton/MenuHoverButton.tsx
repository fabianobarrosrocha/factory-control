"use client";

import { ReactNode } from "react";
import Link from "next/link";
import "./MenuHoverButton.css";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type MenuHoverButtonProps = {
  name: string;
  menuItens: { id: number; item: string; route: string }[];
  children: ReactNode;
  collapsed?: boolean;
};

export default function MenuHoverButton({ name, menuItens, children, collapsed = false }: MenuHoverButtonProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="sidebar-menu-trigger"
          aria-label={name}
          title={collapsed ? name : undefined}
          data-collapsed={collapsed}
        >
          {children}
          <span className={collapsed ? "sr-only" : "sidebar-menu-name"}>{name}</span>
          {!collapsed && <ChevronRight className="sidebar-menu-chevron" aria-hidden="true" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="start" sideOffset={8} collisionPadding={12}>
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {menuItens.map((item) => (
          <DropdownMenuItem className="cursor-pointer" asChild key={item.id}>
            <Link href={item.route}>{item.item}</Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

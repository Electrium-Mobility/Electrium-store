"use client";
import Link from "next/link";
import {
  LayoutDashboard,
  User,
  ShoppingCart,
  ClipboardList,
  Settings as SettingsIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { createClient } from "@/utils/supabase/client";
import { LanguageProvider, useLanguage } from "@/app/context/LanguageContext";

function DashboardContent({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const pathname = usePathname();
  const [userInitials, setUserInitials] = useState("EM");
  const [loading, setLoading] = useState(true);

  const navigation = [
    { nameKey: "overview", href: "/dashboard", icon: LayoutDashboard },
    { nameKey: "myOrders", href: "/dashboard/orders", icon: ShoppingCart },
    { nameKey: "tasks", href: "/dashboard/tasks", icon: ClipboardList },
    { nameKey: "profile", href: "/dashboard/profile", icon: User },
    { nameKey: "settings", href: "/dashboard/settings", icon: SettingsIcon },
  
  ] as const;

  useEffect(() => {
    async function fetchUserProfile() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from("customers")
          .select("first_name, last_name")
          .eq("id", user.id)
          .single();
        if (profile?.first_name && profile?.last_name) {
          setUserInitials(
            `${profile.first_name[0]}${profile.last_name[0]}`.toUpperCase()
          );
        } else if (profile?.first_name) {
          setUserInitials(profile.first_name[0].toUpperCase());
        } else if (user.email) {
          setUserInitials(user.email[0].toUpperCase());
        }
      }
      setLoading(false);
    }
    fetchUserProfile();
  }, []);

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Sidebar */}
      <aside className="w-64 bg-[hsl(var(--background))] shadow-xl flex flex-col rounded-r-3xl m-2 border border-[hsl(var(--border))]">
        <div className="flex flex-col items-center p-8 border-b border-[hsl(var(--border))]">
          <div className="w-16 h-16 rounded-full bg-[hsl(var(--status-success-bg))] flex items-center justify-center mb-3 shadow-md">
            <span className="text-2xl font-bold text-[hsl(var(--status-success-text))]">
              {userInitials}
            </span>
          </div>
          <h1 className="text-xl font-bold text-[hsl(var(--text-primary))]">
            {t("myAccount")}
          </h1>
        </div>
        <nav className="flex-1 mt-8 space-y-2 px-4">
          {navigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.nameKey}
                href={item.href}
                className={`flex items-center gap-3 px-5 py-3 rounded-xl font-medium transition-all duration-200 group border border-transparent bg-transparent
                ${isActive ? "bg-[hsl(var(--status-success-bg))] text-[hsl(var(--status-success-text))] border-[hsl(var(--border))] shadow-md" : "text-[hsl(var(--text-secondary))] hover:bg-[hsl(var(--surface-hover))] hover:text-[hsl(var(--status-success-text))] hover:border-[hsl(var(--border))] hover:shadow-sm"}
                hover:scale-[1.03]`}
              >
                <item.icon
                  className={`w-5 h-5 ${isActive ? "text-[hsl(var(--status-success-text))]" : "text-[hsl(var(--text-muted))] group-hover:text-[hsl(var(--status-success-text))]"}`}
                />
                <span>{t(item.nameKey)}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto mb-6 px-8 text-xs text-[hsl(var(--text-muted))] text-center">
          &copy; {new Date().getFullYear()} Electrium Mobility
        </div>
      </aside>
      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <LanguageProvider>
      <DashboardContent>{children}</DashboardContent>
    </LanguageProvider>
  );
}
"use client";
import { useState, useEffect } from "react";
import { Moon, Sun, LogOut, Settings, Bell, Globe } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { useLanguage } from "@/app/context/LanguageContext";
import { Language } from "@/app/lib/translations";

const languages = [
  { code: "en", label: "English" },
  { code: "fr", label: "Français" },
  { code: "es", label: "Español" },
];

export default function SettingsPage() {
  const { language, setLanguage, t } = useLanguage();
  const [darkMode, setDarkMode] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [notifSaving, setNotifSaving] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);


  useEffect(() => {
    // Check for dark mode preference in localStorage
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("theme");
      if (stored === "dark") {
        setDarkMode(true);
        window.document.documentElement.classList.add("dark");
      } else {
        setDarkMode(false);
        window.document.documentElement.classList.remove("dark");
      }
    }
    // Check for notifications preference
    const loadNotificationSetting = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if(!user) return;
      const {data, error} = await supabase
        .from("customers")
        .select("notifications_enabled")
        .eq("id", user.id)
        .single();
      if (!error && data) {
        setNotifications(data.notifications_enabled);
      }
    };
    loadNotificationSetting();
  }, []);

  const handleDarkModeToggle = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        const root = window.document.documentElement;
        if (next) {
          root.classList.add("dark");
          localStorage.setItem("theme", "dark");
        } else {
          root.classList.remove("dark");
          localStorage.setItem("theme", "light");
        }
      }
      return next;
    });
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLanguage(e.target.value as Language);
  };

  const handleNotificationsToggle = async () => {
    if (notifSaving) return;

    const next = !notifications;
    setNotifications(next);
    setNotifSaving(true);
    setNotifError(null);

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setNotifications(!next);
      setNotifError(t("notifSaveError"));
      setNotifSaving(false);
      return;
    }

    const { data, error } = await supabase
      .from("customers")
      .update({ notifications_enabled: next })
      .eq("id", user.id)
      .select();

    if (error || !data || data.length === 0) {
      setNotifications(!next);
      setNotifError(t("notifSaveError"));
    }

    setNotifSaving(false);
  };

  return (
    <div className="space-y-6 bg-background min-h-screen pb-10">
      <div className="bg-background shadow-sm border-b">
        <div className="px-6 py-4 flex items-center space-x-3">
          <div className="w-10 h-10 bg-status-info-bg rounded-full flex items-center justify-center">
            <Settings className="h-5 w-5 text-text-link" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-text-primary">
              {t("settings")}
            </h1>
            <p className="text-base text-text-secondary">
              {t("settingsSubtitle")}
            </p>
          </div>
        </div>
      </div>

      <div className="px-6 max-w-2xl mx-auto grid grid-cols-1 gap-6">
        {/* Dark Mode Toggle */}
        <div className="bg-background rounded-xl shadow-sm p-6 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {darkMode ? (
              <Moon className="h-5 w-5 text-text-secondary" />
            ) : (
              <Sun className="h-5 w-5 text-status-warning-text" />
            )}
            <span className="text-base font-semibold text-text-primary">
              {t("darkMode")}
            </span>
          </div>
          <button
            onClick={handleDarkModeToggle}
            className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-300 ${darkMode ? "bg-btn-primary" : "bg-surface-hover"}`}
            aria-label="Toggle dark mode"
          >
            <span
              className={`inline-block w-5 h-5 bg-background rounded-full shadow transform transition-transform duration-300 ${darkMode ? "translate-x-5" : "translate-x-0"}`}
            ></span>
          </button>
        </div>

        {/* Language Selector */}
        <div className="bg-background rounded-xl shadow-sm p-6 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Globe className="h-5 w-5 text-text-link" />
            <span className="text-base font-semibold text-text-primary">
              {t("language")}
            </span>
          </div>
          <select
            value={language}
            onChange={handleLanguageChange}
            className="px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors bg-background text-text-primary"
          >
            {languages.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        {/* Notifications Toggle */}
        <div className="bg-background rounded-xl shadow-sm p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-start space-x-2">
              <Bell className="h-5 w-5 text-status-success-text mt-0.5" />
              <div>
                <span className="text-base font-semibold text-text-primary">
                  {t("notifications")}
                </span>
                <p className="text-sm text-text-secondary">
                  {t("notificationsDescription")}
                </p>
              </div>
            </div>
            <button
              onClick={handleNotificationsToggle}
              disabled={notifSaving}
              className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-300 disabled:opacity-50 ${notifications ? "bg-btn-primary" : "bg-surface-hover"}`}
              aria-label="Toggle notifications"
            >
              <span
                className={`inline-block w-5 h-5 bg-background rounded-full shadow transform transition-transform duration-300 ${notifications ? "translate-x-5" : "translate-x-0"}`}
              ></span>
            </button>
          </div>
          {notifError && (
            <p className="mt-2 text-sm text-status-error-text">{notifError}</p>
          )}
        </div>
        
        {/* Log Out */}
        <div className="bg-background rounded-xl shadow-sm p-6 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <LogOut className="h-5 w-5 text-status-error-text" />
            <span className="text-base font-semibold text-text-primary">
              {t("logOut")}
            </span>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="px-4 py-2 bg-btn-danger text-text-inverse rounded-lg font-semibold hover:bg-btn-danger-hover transition-colors disabled:opacity-50"
          >
            {loggingOut ? t("loggingOut") : t("logOut")}
          </button>
        </div>
      </div>
    </div>
  );
}
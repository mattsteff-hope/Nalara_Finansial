"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../../utils";

export function Tabs({
  tabs,
  defaultTab,
  showTabBar = true,
}: {
  tabs: { key: string; label: string; content: React.ReactNode }[];
  defaultTab?: string;
  showTabBar?: boolean;
}) {
  const [active, setActive] = useState(defaultTab ?? tabs[0]?.key);
  const activeTab = tabs.find((t) => t.key === active) ?? tabs[0];

  // Sidebar links change ?tab=... via a soft navigation; the client component
  // instance survives it, so follow a new defaultTab prop as well.
  useEffect(() => {
    if (defaultTab) setActive(defaultTab);
  }, [defaultTab]);

  return (
    <div className="flex flex-col gap-4">
      {showTabBar && (
      <div className="flex gap-1 border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActive(tab.key)}
            className={cn(
              "-mb-px rounded-t-md border-b-2 px-4 py-2 text-sm font-medium transition-all duration-150 ease-out active:scale-[0.98]",
              tab.key === activeTab?.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:bg-accent/50 hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeTab?.key}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
        >
          {activeTab?.content}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

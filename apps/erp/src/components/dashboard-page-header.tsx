"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@nalara/i18n";
import { PageHeader } from "@/components/page-header";

/**
 * Page-header bridge for server-rendered workspace pages. The title and
 * description are dictionary keys, so the header follows the one-click
 * language switch even though the page around it is a Server Component.
 */
export function DashboardPageHeader({
  titleKey,
  title,
  descriptionKey,
  description,
  values,
  actions,
}: {
  titleKey?: string;
  title?: string;
  descriptionKey?: string;
  description?: ReactNode;
  values?: Record<string, string | number>;
  actions?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <PageHeader
      title={titleKey ? t(titleKey, values) : (title ?? "")}
      description={descriptionKey ? t(descriptionKey, values) : description}
      actions={actions}
    />
  );
}

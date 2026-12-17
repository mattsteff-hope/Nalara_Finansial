"use client";

import Link from "next/link";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";

export function NewProjectAction() {
  const { t } = useLanguage();
  return (
    <Button asChild>
      <Link href="/dashboard/projects/new">{t("projects.newAction")}</Link>
    </Button>
  );
}

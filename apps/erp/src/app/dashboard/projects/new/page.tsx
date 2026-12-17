"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { useLanguage } from "@nalara/i18n";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { createProjectAction } from "../actions";

export default function NewProjectPage() {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState(createProjectAction, undefined);

  return (
    <main className="flex flex-1 flex-col gap-6">
      <DashboardPageHeader
        titleKey="page.projects.new.title"
        descriptionKey="page.projects.new.description"
      />
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>{t("projects.form.details")}</CardTitle>
          <CardDescription>{t("projects.form.detailsHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="name">{t("projects.form.name")}</Label>
              <Input
                id="name"
                name="name"
                placeholder={t("projectAdmin.projects.form.namePlaceholder")}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="periodLabel">{t("projects.form.period")}</Label>
              <Input id="periodLabel" name="periodLabel" placeholder="Q1–Q2 2027" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="currency">{t("projects.form.currency")}</Label>
                <Input id="currency" name="currency" defaultValue="IDR" maxLength={3} required />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="contingencyPercent">{t("projects.form.contingency")}</Label>
                <Input
                  id="contingencyPercent"
                  name="contingencyPercent"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={10}
                  required
                />
              </div>
            </div>
            {state?.error && (
              <p role="alert" className="text-sm text-destructive">
                {state.error}
              </p>
            )}
            <Button type="submit" disabled={pending} className="mt-2">
              {pending ? t("projects.form.submitting") : t("projects.form.submit")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

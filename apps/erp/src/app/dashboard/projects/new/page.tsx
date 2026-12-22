"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@nalara/ui/components/ui/card";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { createProjectAction } from "../actions";

export default function NewProjectPage() {
  const [state, formAction, pending] = useActionState(createProjectAction, undefined);

  return (
    <main className="flex flex-1 flex-col items-center gap-6">
      <div className="w-full max-w-lg">
        <Link href="/dashboard" className="text-sm text-muted-foreground underline">
          ← Back to dashboard
        </Link>
      </div>
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>New project</CardTitle>
          <CardDescription>
            Project-level budgeting, Direct / Indirect / Contingency categories, per spec. The Contingency line is
            calculated automatically once you add Direct or Indirect lines.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="name">Project name</Label>
              <Input id="name" name="name" placeholder="Regional Fieldwork Study, NTT" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="periodLabel">Period (optional)</Label>
              <Input id="periodLabel" name="periodLabel" placeholder="Q1–Q2 2027" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="currency">Currency</Label>
                <Input id="currency" name="currency" defaultValue="IDR" maxLength={3} required />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="contingencyPercent">Contingency %</Label>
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
              {pending ? "Creating…" : "Create project"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

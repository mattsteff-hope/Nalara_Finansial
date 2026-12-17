"use client";

import { useActionState, useState } from "react";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { changeTeammateRoleAction } from "../actions";
import { ROLE_OPTIONS, OUTLET_SCOPED_ROLES } from "../role-options";

export type OutletOption = { id: number; name: string };

/**
 * Inline role picker next to each teammate on Settings (Phase 19,
 * "role-based permissions"; Phase 26 added the outlet picker for
 * Waiter/Kitchen). Auto-submits on change rather than needing a
 * separate save button, matches the toggle-style controls already
 * used elsewhere in Settings (e.g. active/inactive contacts). Only
 * rendered for a Client Admin viewer, and never for the signed-in
 * user's own row (see changeTeammateRoleAction).
 */
export function TeammateRoleForm({
  userId,
  currentRole,
  currentWarehouseId,
  outlets,
}: {
  userId: string;
  currentRole: string;
  currentWarehouseId: number | null;
  outlets: OutletOption[];
}) {
  const { t, roleLabel } = useLanguage();
  const [state, formAction, pending] = useActionState(changeTeammateRoleAction, undefined);
  // Local mirror of the role select so the outlet picker's required-ness
  // (Waiter/Kitchen) updates immediately, before the server round trip.
  const [role, setRole] = useState(currentRole);
  const outletRequired = OUTLET_SCOPED_ROLES.includes(role);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex items-center gap-1">
        {(outletRequired || outlets.length > 0) && (
          <Select
            name="warehouseId"
            defaultValue={currentWarehouseId ?? ""}
            disabled={pending}
            className="h-7 w-32 text-xs"
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
          >
            <option value="">
              {outletRequired ? t("settingsAuth.roleForm.chooseOutlet") : t("settingsAuth.roleForm.noOutlet")}
            </option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        )}
        <Select
          name="role"
          defaultValue={currentRole}
          disabled={pending}
          className="h-7 w-32 text-xs"
          onChange={(e) => {
            setRole(e.currentTarget.value);
            e.currentTarget.form?.requestSubmit();
          }}
        >
          {ROLE_OPTIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {roleLabel(r.value)}
            </option>
          ))}
        </Select>
      </div>
      {state?.error && <p className="max-w-[220px] text-right text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

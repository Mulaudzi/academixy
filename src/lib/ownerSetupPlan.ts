export const ownerSetupAreaIds = [
  "school_profile",
  "roles_permissions",
  "people",
  "approval_rules",
  "academics",
  "attendance",
  "finance",
  "communications",
  "campus_life",
  "reports",
] as const;

export type OwnerSetupAreaId = (typeof ownerSetupAreaIds)[number];

export type OwnerSetupArea = {
  id: OwnerSetupAreaId;
  label: string;
  description: string;
  href: string;
  required?: boolean;
};

export const ownerSetupAreas: OwnerSetupArea[] = [
  { id: "school_profile", label: "School profile", description: "Confirm the school identity, contact details and visible services.", href: "/dashboard/settings?tab=school", required: true },
  { id: "roles_permissions", label: "Roles and permissions", description: "Review role permissions before assigning access to anyone.", href: "/dashboard/settings?tab=roles", required: true },
  { id: "people", label: "People and access", description: "Add the school team and decide who needs access to each area.", href: "/dashboard/settings?tab=users", required: true },
  { id: "approval_rules", label: "Approval rules", description: "Choose which sensitive actions need Administrator, Master or Owner approval.", href: "/dashboard/settings?tab=approvals", required: true },
  { id: "academics", label: "Academic structure", description: "Create grades, classes, subjects, timetables, assignments and exams.", href: "/dashboard/classes" },
  { id: "attendance", label: "Attendance", description: "Prepare registers and agree on the attendance process.", href: "/dashboard/attendance" },
  { id: "finance", label: "Fees and finance", description: "Configure fee structures, invoices, payments and finance access.", href: "/dashboard/fees" },
  { id: "communications", label: "Communications", description: "Prepare contacts, templates, providers and communication consent.", href: "/communications" },
  { id: "campus_life", label: "Campus life", description: "Set up events, library, transport, health and discipline where needed.", href: "/dashboard/events" },
  { id: "reports", label: "Reports and oversight", description: "Choose the reports the Owner will use to monitor the school.", href: "/dashboard/reports" },
];

export const requiredOwnerSetupAreaIds = ownerSetupAreas.filter(area => area.required).map(area => area.id);
export const defaultOwnerSetupAreaIds = ownerSetupAreas.map(area => area.id);

export function normalizeOwnerSetupAreaIds(value: unknown): OwnerSetupAreaId[] {
  if (!Array.isArray(value)) return [...defaultOwnerSetupAreaIds];
  const allowed = new Set<OwnerSetupAreaId>(ownerSetupAreaIds);
  const selected = value.filter((item): item is OwnerSetupAreaId =>
    typeof item === "string" && allowed.has(item as OwnerSetupAreaId));
  return ownerSetupAreaIds.filter(id => selected.includes(id) || requiredOwnerSetupAreaIds.includes(id));
}

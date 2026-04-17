import type { Company, DailyChange } from "./types.js";

function toChangeRecord(
  company: Company,
  changeDate: string,
  changeType: DailyChange["change_type"],
  oldValue: string | null,
  newValue: string | null,
): DailyChange {
  return {
    change_date: changeDate,
    company_num: company.company_num,
    change_type: changeType,
    old_value: oldValue,
    new_value: newValue,
    company_name: company.company_name,
    company_status: company.company_status,
    county: company.county,
    nace_v2_code: company.nace_v2_code,
    nace_description: company.nace_description,
    company_reg_date: company.company_reg_date,
  };
}

export function detectChanges(
  previousSnapshot: Map<number, Company>,
  currentSnapshot: Map<number, Company>,
  date: string,
): DailyChange[] {
  const changes: DailyChange[] = [];

  for (const [companyNum, current] of currentSnapshot) {
    const previous = previousSnapshot.get(companyNum);

    if (!previous) {
      changes.push(toChangeRecord(current, date, "new_company", null, current.company_name));
      continue;
    }

    if (previous.company_name !== current.company_name) {
      changes.push(
        toChangeRecord(current, date, "name_changed", previous.company_name, current.company_name),
      );
    }

    if (previous.company_status !== current.company_status) {
      if (current.company_status === "Dissolved") {
        changes.push(
          toChangeRecord(current, date, "dissolved", previous.company_status, current.company_status),
        );
      } else {
        changes.push(
          toChangeRecord(
            current,
            date,
            "status_changed",
            previous.company_status,
            current.company_status,
          ),
        );
      }
    }
  }

  return changes;
}

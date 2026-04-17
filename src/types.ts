export interface CRORecord {
  _id?: number;
  company_num: number;
  company_name: string;
  company_status_code: number;
  company_status: string;
  company_type_code: number;
  company_type: string;
  company_reg_date: string | null;
  last_ar_date: string | null;
  company_address_1: string | null;
  company_address_2: string | null;
  company_address_3: string | null;
  company_address_4: string | null;
  comp_dissolved_date: string | null;
  nard: string | null;
  last_accounts_date: string | null;
  company_status_date: string | null;
  nace_v2_code: number | null;
  eircode: string | null;
  company_name_eff_date: string | null;
  company_type_eff_date: string | null;
  princ_object_code: string | null;
}

export interface Company extends CRORecord {
  nace_description: string | null;
  county: string | null;
  lat: number | null;
  lng: number | null;
  geocoded_at: string | null;
  first_seen_date: string;
  last_updated_date: string;
}

export type ChangeType = "new_company" | "status_changed" | "dissolved" | "name_changed";

export interface DailyChange {
  id?: number;
  change_date: string;
  company_num: number;
  change_type: ChangeType;
  old_value: string | null;
  new_value: string | null;
  company_name: string;
  company_status: string;
  county: string | null;
  nace_v2_code: number | null;
  nace_description: string | null;
  company_reg_date: string | null;
}

export interface SearchQuery {
  q?: string;
  status?: string;
  county?: string;
  nace?: number;
  from_date?: string;
  to_date?: string;
  limit: number;
  offset: number;
}

export interface SearchResult {
  company_num: number;
  company_name: string;
  company_status: string;
  company_type: string;
  company_reg_date: string | null;
  county: string | null;
  nace_v2_code: number | null;
  nace_description: string | null;
  company_address_1: string | null;
  company_address_4: string | null;
}

export interface GeocodeResult {
  lat: number;
  lng: number;
  display_name: string;
}

export type NACEMap = Record<string, string>;

export interface IndustryCount {
  nace_v2_code: number;
  nace_description: string | null;
  count: number;
}

export interface IngestResult {
  total_records: number;
  upserted: number;
  new_companies: number;
  status_changes: number;
  errors: number;
  date: string;
}

import countyData from "../data/counties.json";

interface CountyData {
  canonical: string[];
  aliases: Record<string, string>;
  postalDistrictToCounty?: Record<string, string>;
}

const counties = countyData as CountyData;

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

function normalizeCandidate(candidate: string): string {
  return candidate.replace(/\s+/g, " ").trim();
}

export function extractCounty(address4: string | null): string | null {
  if (!address4 || !address4.trim()) {
    return null;
  }

  const withoutIreland = address4.replace(/,\s*Ireland\s*$/i, "").trim();
  if (!withoutIreland) {
    return null;
  }

  const parts = withoutIreland
    .split(",")
    .map((part) => normalizeCandidate(part))
    .filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  let candidate = parts[parts.length - 1];
  candidate = candidate.replace(/^co\.?\s+/i, "").trim();
  candidate = candidate.replace(/\s+\d+[A-Z]?$/i, "").trim();

  const aliasKey = candidate.toLowerCase();
  const aliasMatch = counties.aliases[aliasKey];
  if (aliasMatch) {
    return aliasMatch;
  }

  const titled = toTitleCase(candidate);
  if (counties.canonical.includes(titled)) {
    return titled;
  }

  const postalMatch = counties.postalDistrictToCounty?.[titled];
  return postalMatch ?? titled;
}

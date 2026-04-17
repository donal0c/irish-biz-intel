#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")/.."
npx tsx src/ingest.ts
echo "Ingest complete: $(date)"

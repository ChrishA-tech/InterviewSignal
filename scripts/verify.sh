#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
python -m pytest -q
python evaluate.py
git diff --exit-code HEAD -- reports/metrics.json

# Exercise the exact files to be delivered, with no repository or model access.
bundle=$(mktemp -d)
trap 'if [[ -n "${server:-}" ]]; then kill "$server" 2>/dev/null || true; fi' EXIT
mkdir -p "$bundle/reports"
cp app.py engine.py requirements.txt "$bundle/"
cp reports/{ai,metrics}.json "$bundle/reports/"
cp -R dist "$bundle/"
cp node_modules/@fontsource-variable/inter/LICENSE "$bundle/inter-LICENSE"
cp node_modules/@fontsource-variable/manrope/LICENSE "$bundle/manrope-LICENSE"
printf '%s\n' 'Install Python 3.12, then run from this directory:' 'python -m pip install -r requirements.txt' 'python -m uvicorn app:app --host 127.0.0.1 --port 8010 --no-access-log' 'Open http://127.0.0.1:8010. Use de-identified data only.' > "$bundle/START.txt"
export TEST_URL=http://127.0.0.1:18010
(cd "$bundle" && exec python -B -m uvicorn app:app --host 127.0.0.1 --port 18010 --no-access-log) &
server=$!
curl --retry 10 --retry-delay 1 --retry-connrefused -fsS "$TEST_URL/api/evaluation" >/dev/null
kill -0 "$server"
npm test
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  echo "bundle=$bundle" >> "$GITHUB_OUTPUT"
else
  echo "Verified bundle at $bundle"
fi

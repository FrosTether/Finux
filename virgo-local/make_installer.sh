#!/usr/bin/env bash
# Builds virgo-install.sh: one self-contained file with the governor embedded.
set -euo pipefail
cd "$(dirname "$0")"
gov=$(base64 -w0 virgo_governor.py)
brain=$(base64 -w0 virgo_brain.py)
dash=$(base64 -w0 dashboard.html)
sed -e "s|__GOVERNOR_B64__|$gov|" -e "s|__BRAIN_B64__|$brain|" -e "s|__DASHBOARD_B64__|$dash|" install.template.sh > virgo-install.sh
chmod +x virgo-install.sh
echo "wrote virgo-install.sh ($(wc -c < virgo-install.sh) bytes)"

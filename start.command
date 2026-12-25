#!/usr/bin/env bash
# Double-click in Finder to start Bid Builder on a Mac.
cd "$(dirname "$0")" && ./start.sh "$@"
echo; read -n 1 -s -r -p "Press any key to close this window."

#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
chmod +x "$DIR/run_backend.sh" "$DIR/run_frontend.sh"

"$DIR/run_backend.sh" &
BACK_PID=$!
sleep 3
"$DIR/run_frontend.sh" &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null" EXIT
wait

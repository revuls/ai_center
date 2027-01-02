#!/usr/bin/env bash
# Starts AI Center and opens it in the browser.
# macOS: double click. Linux: run ./ai-center.command. Close this window or press Ctrl+C to stop it.
# The AI works in workspace/ (not in Git). For another folder: ./ai-center.command --cwd ../my-repo
# Other options also go to «serve».
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

fail() {
  printf '\n✖ %s\n' "$1" >&2
  [ -t 0 ] && read -r -p 'Press Enter to close…' _
  exit 1
}
free() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# Opened from a file manager, nvm may not be loaded
if ! command -v node >/dev/null 2>&1; then
  export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
  [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ] && . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
fi
command -v node >/dev/null 2>&1 || fail 'Node.js 18 or later is needed: https://nodejs.org'
[ "$(node -p 'parseInt(process.versions.node, 10)')" -ge 18 ] || fail "Node.js 18 or later is needed (this is $(node --version))"

mkdir -p workspace || fail 'Could not create the workspace folder'

# First free port: another copy may already be open
port=4317
until free "$port"; do
  port=$((port + 1))
  [ "$port" -le 4337 ] || fail 'No free port between 4317 and 4337'
done

# Open the browser once the server answers
(
  for _ in $(seq 50); do
    if ! free "$port"; then
      if command -v open >/dev/null 2>&1 && [ "$(uname)" = Darwin ]; then open "http://localhost:$port"
      elif command -v xdg-open >/dev/null 2>&1; then xdg-open "http://localhost:$port" >/dev/null 2>&1
      fi
      exit
    fi
    sleep 0.2
  done
) &

node cli/aic.mjs serve --port "$port" --cwd workspace "$@" # the last --cwd wins
code=$?
# 130 and 143: stopped on purpose
case $code in 0|130|143) ;; *) fail "AI Center stopped with an error (code $code)" ;; esac

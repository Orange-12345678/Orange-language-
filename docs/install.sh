#!/bin/sh
# Installs Orange: the `orange` command (Orange and Orange+), for macOS and Linux.
#   curl -fsSL https://orange-12345678.github.io/Orange-language-/install.sh | sh
# Also install Orange Studio (the optional app):
#   curl -fsSL https://orange-12345678.github.io/Orange-language-/install.sh | sh -s -- --studio
# Only Orange Studio:  ... | sh -s -- --studio-only
#
# Files downloaded with curl aren't marked as "from the internet", so macOS opens them without
# the "can't be opened" warning that a web-browser download gets.
set -eu

REPO="Orange-12345678/Orange-language-"
BASE="${ORANGE_DOWNLOAD:-https://github.com/$REPO/releases/latest/download}"
HOME_DIR="${ORANGE_HOME:-$HOME/.orange}"
BIN="$HOME_DIR/bin"

language=yes
studio=no
for arg in "$@"; do
  case "$arg" in
    --studio) studio=yes ;;
    --studio-only) studio=yes; language=no ;;
    *) echo "Unknown option: $arg (use --studio or --studio-only)"; exit 64 ;;
  esac
done

say() { printf '%s\n' "$*"; }
fail() { printf 'Orange install stopped: %s\n' "$*" >&2; exit 1; }
command -v curl >/dev/null 2>&1 || fail "curl is needed"

os=$(uname -s)
arch=$(uname -m)
case "$os" in
  Darwin) program=orange-macos ;;
  Linux)
    case "$arch" in
      x86_64 | amd64) program=orange-linux-x64 ;;
      aarch64 | arm64) program=orange-linux-arm64 ;;
      *) fail "Orange doesn't have a version for $arch computers yet" ;;
    esac ;;
  *) fail "on Windows, open PowerShell and run:  irm https://orange-12345678.github.io/Orange-language-/install.ps1 | iex" ;;
esac

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT INT TERM
get() { say "Downloading $1 ..."; curl -fL --progress-bar -o "$2" "$BASE/$1" || fail "could not download $1. Check your internet. If that is fine, the newest Orange release does not have this file yet: see https://github.com/$REPO/releases"; }

if [ "$language" = yes ]; then
  mkdir -p "$BIN"
  get "$program" "$tmp/orange"
  chmod +x "$tmp/orange"
  "$tmp/orange" --version >/dev/null 2>&1 || fail "the downloaded orange program didn't start"
  mv -f "$tmp/orange" "$BIN/orange"
  # `orangeplus` is the same command; `orangeplus new hello` makes an Orange+ file
  printf '#!/bin/sh\nORANGE_DEFAULT=plus\nexport ORANGE_DEFAULT\nexec "$(dirname "$0")/orange" "$@"\n' > "$BIN/orangeplus"
  chmod +x "$BIN/orangeplus"

  # put ~/.orange/bin on the PATH for new terminal windows
  line="export PATH=\"$BIN:\$PATH\""
  added=""
  for rc in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.profile"; do
    case "$rc" in
      */.zshrc) [ "$os" = Darwin ] || [ -f "$rc" ] || continue ;;
      */.bashrc) [ -f "$rc" ] || continue ;;
    esac
    if ! grep -qs "$BIN" "$rc"; then
      printf '\n# Orange\n%s\n' "$line" >> "$rc"
      added="$added $rc"
    fi
  done
  if [ -d "$HOME/.config/fish" ] && ! grep -qs "$BIN" "$HOME/.config/fish/config.fish"; then
    mkdir -p "$HOME/.config/fish"
    printf '\n# Orange\nfish_add_path %s\n' "$BIN" >> "$HOME/.config/fish/config.fish"
  fi
  say ""
  say "$("$BIN/orange" --version) is installed in $BIN"
fi

if [ "$studio" = yes ]; then
  if [ "$os" = Darwin ]; then
    get Orange-Studio.dmg "$tmp/Orange-Studio.dmg"
    mkdir "$tmp/mnt"
    hdiutil attach -nobrowse -quiet -mountpoint "$tmp/mnt" "$tmp/Orange-Studio.dmg" || fail "could not open Orange-Studio.dmg"
    apps=/Applications
    [ -w "$apps" ] || { apps="$HOME/Applications"; mkdir -p "$apps"; }
    rm -rf "$apps/Orange Studio.app"
    cp -R "$tmp/mnt/Orange Studio.app" "$apps/" || { hdiutil detach -quiet "$tmp/mnt"; fail "could not copy Orange Studio into $apps"; }
    hdiutil detach -quiet "$tmp/mnt" || true
    xattr -dr com.apple.quarantine "$apps/Orange Studio.app" 2>/dev/null || true
    say "Orange Studio is installed in $apps. Open it from Launchpad or Spotlight."
  else
    mkdir -p "$BIN"
    get Orange-Studio.AppImage "$tmp/orange-studio"
    chmod +x "$tmp/orange-studio"
    mv -f "$tmp/orange-studio" "$BIN/orange-studio"
    mkdir -p "$HOME/.local/share/applications"
    cat > "$HOME/.local/share/applications/orange-studio.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Orange Studio
Comment=Write and run Orange and Orange+ code
Exec="$BIN/orange-studio" %f
Terminal=false
Categories=Development;
DESKTOP
    say "Orange Studio is installed. Open it from your apps menu, or run orange-studio."
  fi
fi

if [ "$language" = yes ]; then
  say ""
  say "Try it (in a NEW terminal window):"
  say "  orange new hello"
  say "  orange hello.orange"
  case ":$PATH:" in *":$BIN:"*) ;; *) say "" ; say "Or right now, in this window:  export PATH=\"$BIN:\$PATH\"" ;; esac
fi

#!/bin/sh
# Makes Orange.pkg, the Mac installer for the orange command (puts it in /usr/local/bin, which is
# already on every Mac's PATH). Runs on a Mac:  sh installers/mac/make-pkg.sh <orange program> <version> <output folder>
# If a "Developer ID Installer" identity is given in MAC_INSTALLER_IDENTITY, the package is signed with it.
set -eu
bin=$1 version=$2 out=$3
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
mkdir -p "$work/root/usr/local/bin" "$work/resources" "$out"
install -m 0755 "$bin" "$work/root/usr/local/bin/orange"
printf '#!/bin/sh\n# the same as orange, but `orangeplus new hello` makes an Orange+ file\nORANGE_DEFAULT=plus\nexport ORANGE_DEFAULT\nexec /usr/local/bin/orange "$@"\n' > "$work/root/usr/local/bin/orangeplus"
chmod 0755 "$work/root/usr/local/bin/orangeplus"
pkgbuild --root "$work/root" --identifier io.github.orange12345678.orange --version "$version" --install-location / "$work/orange-component.pkg"
sed "s/__VERSION__/$version/g" "$here/welcome.html" > "$work/resources/welcome.html"
cp "$here/conclusion.html" "$work/resources/conclusion.html"
sed "s/__VERSION__/$version/g" "$here/distribution.xml" > "$work/distribution.xml"
sign=""
if [ -n "${MAC_INSTALLER_IDENTITY:-}" ]; then sign="--sign $MAC_INSTALLER_IDENTITY"; fi
# shellcheck disable=SC2086
productbuild --distribution "$work/distribution.xml" --resources "$work/resources" --package-path "$work" $sign "$out/Orange.pkg"
rm -rf "$work"
echo "$out/Orange.pkg"

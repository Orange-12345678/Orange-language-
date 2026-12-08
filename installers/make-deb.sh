#!/bin/sh
# Makes a Debian/Ubuntu package (.deb) of the orange program, so Linux users can double-click to install.
#   sh installers/make-deb.sh <orange program> <amd64|arm64> <version> <output folder>
set -eu
bin=$1 arch=$2 version=$(echo "$3" | tr - '~') out=$4  # 1.0.0-alpha becomes 1.0.0~alpha (the Debian way to say "before 1.0.0")
work=$(mktemp -d)
mkdir -p "$work/DEBIAN" "$work/usr/bin"
chmod 0755 "$work" "$work/usr" "$work/usr/bin"
install -m 0755 "$bin" "$work/usr/bin/orange"
printf '#!/bin/sh\n# the same as orange, but `orangeplus new hello` makes an Orange+ file\nORANGE_DEFAULT=plus\nexport ORANGE_DEFAULT\nexec /usr/bin/orange "$@"\n' > "$work/usr/bin/orangeplus"
chmod 0755 "$work/usr/bin/orangeplus"
size=$(du -sk "$work/usr" | cut -f1)
cat > "$work/DEBIAN/control" <<CONTROL
Package: orange-lang
Version: $version
Architecture: $arch
Maintainer: The Orange team <https://github.com/Orange-12345678/Orange-language->
Installed-Size: $size
Recommends: python3
Section: devel
Priority: optional
Homepage: https://orange-12345678.github.io/Orange-language-/
Description: Orange and Orange+, friendly programming languages
 The orange command runs Orange (.orange) and Orange+ (.orangeplus) programs.
 Write code in any text editor and run it with: orange hello.orange
 Games and web pages open in a window. Orange+ uses Python 3.
CONTROL
mkdir -p "$out"
dpkg-deb --root-owner-group --build "$work" "$out/orange_${version}_${arch}.deb" >/dev/null
rm -rf "$work"
echo "$out/orange_${version}_${arch}.deb"

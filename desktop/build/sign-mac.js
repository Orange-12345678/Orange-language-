// Runs after the Mac app is put together, before the .dmg is made.
// Without an Apple Developer ID (no CSC_LINK secret), the app gets an "ad-hoc" signature.
// Apple Silicon Macs refuse to start apps with no signature at all ("is damaged"), so this is needed.
// With an Apple Developer ID, electron-builder signs and notarizes the app properly instead.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const UNIVERSAL = 4; // electron-builder's Arch.universal

exports.default = async function signMac(context) {
  if (context.electronPlatformName !== 'darwin' || process.env.CSC_LINK) return;
  // a universal app is made from an Intel copy and an Apple Silicon copy; sign only the finished one
  if (context.arch !== UNIVERSAL) return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  console.log(`  • ad-hoc signing ${app}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
};

#!/usr/bin/env node
// The `orangeplus` command: the same as `orange`, but `orangeplus new hello` makes hello.orangeplus.
process.env.ORANGE_DEFAULT = 'plus';
await import('./orange-cli.js');

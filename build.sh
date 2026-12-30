#!/bin/sh
set -eu

# 构建前端并连同服务端脚本一起打包
export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
npm ci --registry='https://registry.npmjs.org/' --no-audit --no-fund
npm run build
cp server.mjs zstd.mjs package.json run.sh dist/
chmod 755 dist/run.sh

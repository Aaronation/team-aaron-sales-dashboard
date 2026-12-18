const { existsSync } = require('node:fs')
const path = require('node:path')

const icon = path.join(__dirname, 'desktop', 'icon.icns')

/** @type {import('electron-builder').Configuration} */
const config = {
  appId: 'hk.momax.team-aaron-sales-dashboard',
  productName: 'Team Aaron Sales Dashboard',
  directories: {
    output: 'release',
  },
  files: ['desktop/main.cjs', 'desktop/distPath.cjs', 'package.json', '!**/node_modules/**'],
  extraResources: [
    {
      from: 'dist',
      to: 'dist',
    },
  ],
  npmRebuild: false,
  mac: {
    category: 'public.app-category.business',
    identity: null,
    gatekeeperAssess: false,
    target: ['dir', 'dmg'],
  },
  dmg: {
    title: 'Team Aaron Sales Dashboard',
  },
}

if (existsSync(icon)) config.mac.icon = icon

module.exports = config

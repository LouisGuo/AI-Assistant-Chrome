const fs = require('fs')
const path = require('path')

const buildRoot = path.join(__dirname, '..', 'build')
const buildDirs = fs.readdirSync(buildRoot).filter(d => d.startsWith('chrome-') && fs.statSync(path.join(buildRoot, d)).isDirectory())

for (const dir of buildDirs) {
  const buildPath = path.join(__dirname, '..', 'build', dir)

  const sandboxDir = path.join(buildPath, 'sandbox')
  if (!fs.existsSync(sandboxDir)) fs.mkdirSync(sandboxDir, { recursive: true })

  fs.copyFileSync(
    path.join(__dirname, '..', 'public', 'sandbox', 'network-monitor.js'),
    path.join(sandboxDir, 'network-monitor.js')
  )

  const manifestPath = path.join(buildPath, 'manifest.json')
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'))
  if (manifest.web_accessible_resources && manifest.web_accessible_resources.length > 0) {
    if (!manifest.web_accessible_resources[0].resources.includes('sandbox/network-monitor.js')) {
      manifest.web_accessible_resources[0].resources.push('sandbox/network-monitor.js')
    }
  } else {
    manifest.web_accessible_resources = [{ matches: ['<all_urls>'], resources: ['sandbox/network-monitor.js'] }]
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))

  console.log(`[post-build] ${dir}: Copied sandbox/network-monitor.js and updated manifest`)
}

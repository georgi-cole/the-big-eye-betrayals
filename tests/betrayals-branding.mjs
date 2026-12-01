import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Betrayals releases use the approved launcher artwork', () => {
  const iosDirectory = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'
  const androidDirectory = 'android/app/src/main/res/mipmap-xxxhdpi'
  const webDirectory = 'public/assets/betrayals'
  // Review these fingerprints alongside any intentional update to the launcher artwork.
  const artwork = {
    [iosDirectory + '/AppIcon-512@2x.png']:
      '2147446c5fa79892d25473b6f7dae710d51791e6c605740ebe0ae357f059806e',
    [androidDirectory + '/ic_launcher.png']:
      'c446180115af486ce9f1d5041a73310ba721c29de174a237b6efa96df9c2611b',
    [androidDirectory + '/ic_launcher_foreground.png']:
      'b7d3dd3fc7dd87d1c3935699ca0c30b3e47ef44677547f593a5664754783515a',
    [androidDirectory + '/ic_launcher_round.png']:
      '4c52f42061e418fc56532e361be54ff412ef28e024151b1acd51b4e5f2283246',
    [webDirectory + '/app-icon-192.png']:
      '679a7657b0f632f5ae3fa687d1fc2dbac76f5d2a4f2d6d56141f3af5abf027f2',
    [webDirectory + '/app-icon-512.png']:
      '5b52bd8bd33d462d46c42ac3365765bba53a3e5f8e5c9e84f8407f9a4d725f04',
  }
  for (const [path, expected] of Object.entries(artwork)) {
    const asset = readFileSync(new URL('../' + path, import.meta.url))
    assert.equal(createHash('sha256').update(asset).digest('hex'), expected, path)
  }

  assert.match(read('ios/App/Release.xcconfig'), /^ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon$/m)
  const { images } = JSON.parse(read(iosDirectory + '/Contents.json'))
  assert.ok(images.some(({ filename }) => filename === 'AppIcon-512@2x.png'))

  const androidManifest = read('android/app/src/main/AndroidManifest.xml')
  const iconReferences = Array.from(
    androidManifest.matchAll(/android:icon="([^"]+)"/g),
    (match) => match[1]
  )
  assert.ok(iconReferences.length > 0)
  assert.deepEqual(new Set(iconReferences), new Set(['@mipmap/ic_launcher']))
  assert.match(androidManifest, /android:roundIcon="@mipmap\/ic_launcher_round"/)

  const webManifest = JSON.parse(read('public/manifest.json'))
  assert.deepEqual(
    webManifest.icons.map(({ src }) => src),
    ['./assets/betrayals/app-icon-192.png', './assets/betrayals/app-icon-512.png']
  )
})

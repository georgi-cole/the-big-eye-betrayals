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
      'c8c4bd630c03b7556cc27f20380305bab6d462b08543ef15eb2e074a00ec401e',
    [androidDirectory + '/ic_launcher.png']:
      '42ec625807e2a3814624cf3572d282c801c2af650e712c8c12d9ed6205858ce0',
    [androidDirectory + '/ic_launcher_foreground.png']:
      '979fd98baef290c284815f5f5f4c2c642ee1b6b2fbf83a50dcd20cb787560c97',
    [androidDirectory + '/ic_launcher_round.png']:
      '51472a8574c7894b2a681916f9836a874e7f9c4fa2615a761f71ce7bb3fb33b7',
    [webDirectory + '/app-icon-192.png']:
      '42ec625807e2a3814624cf3572d282c801c2af650e712c8c12d9ed6205858ce0',
    [webDirectory + '/app-icon-512.png']:
      '9b83492cd3ddf899df52663ae29bdc9e37594ed31f5e3aaaa79152e6d51de751',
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

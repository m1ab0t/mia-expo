#!/usr/bin/env node

/**
 * Links native Bare addons for Android/iOS builds.
 *
 * This script finds all packages with prebuilt native addons in node_modules
 * and copies them to react-native-bare-kit's expected location.
 *
 * Run this before building the app:
 *   node scripts/link-addons.mjs
 */

import { promises as fs } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const monorepoRoot = path.resolve(projectRoot, '../..')

// Android ABI mappings
const ANDROID_ARCH_MAP = {
  'android-arm64': 'arm64-v8a',
  'android-arm': 'armeabi-v7a',
  'android-ia32': 'x86',
  'android-x64': 'x86_64'
}

// iOS arch mappings
const IOS_ARCH_MAP = {
  'ios-arm64': 'arm64',
  'ios-arm64-simulator': 'arm64-simulator',
  'ios-x64-simulator': 'x64-simulator'
}

async function findNodeModules() {
  // Check monorepo root first (npm hoists here with workspaces)
  const monorepoModules = path.join(monorepoRoot, 'node_modules')
  try {
    await fs.access(monorepoModules)
    return monorepoModules
  } catch {
    // Fallback to local node_modules
    return path.join(projectRoot, 'node_modules')
  }
}

async function findBareKitPath() {
  // Find react-native-bare-kit in node_modules (could be hoisted to monorepo root)
  const locations = [
    path.join(projectRoot, 'node_modules', 'react-native-bare-kit'),
    path.join(monorepoRoot, 'node_modules', 'react-native-bare-kit')
  ]
  for (const localPath of locations) {
    try {
      const realPath = await fs.realpath(localPath)
      return realPath
    } catch {
      // Try next location
    }
  }
  return null
}

async function* walkDir(dir, maxDepth = 5, currentDepth = 0) {
  if (currentDepth > maxDepth) return

  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        yield fullPath
        yield* walkDir(fullPath, maxDepth, currentDepth + 1)
      }
    }
  } catch {
    // Ignore permission errors
  }
}

async function findNativeAddons(nodeModules) {
  const addons = new Map()

  for await (const dir of walkDir(nodeModules)) {
    if (
      dir.endsWith('/prebuilds/android-x64') ||
      dir.endsWith('/prebuilds/ios-arm64')
    ) {
      const prebuildsDir = path.dirname(dir)
      const pkgDir = path.dirname(prebuildsDir)
      const pkgJsonPath = path.join(pkgDir, 'package.json')

      try {
        const pkgJson = JSON.parse(await fs.readFile(pkgJsonPath, 'utf-8'))
        const key = `${pkgJson.name}@${pkgJson.version}`

        if (!addons.has(key)) {
          addons.set(key, {
            name: pkgJson.name,
            version: pkgJson.version,
            prebuildsDir
          })
        }
      } catch {
        // Skip if package.json is missing
      }
    }
  }

  return addons
}

async function linkAndroidAddons(addons, bareKitPath) {
  const addonsDir = path.join(bareKitPath, 'android', 'src', 'main', 'addons')

  // Create ABI directories
  for (const abi of Object.values(ANDROID_ARCH_MAP)) {
    await fs.mkdir(path.join(addonsDir, abi), { recursive: true })
  }

  let linked = 0

  for (const addon of addons.values()) {
    for (const [archSrc, abiDst] of Object.entries(ANDROID_ARCH_MAP)) {
      const srcFile = path.join(
        addon.prebuildsDir,
        archSrc,
        `${addon.name}.bare`
      )
      const dstFile = path.join(
        addonsDir,
        abiDst,
        `lib${addon.name}.${addon.version}.so`
      )

      try {
        await fs.access(srcFile)
        await fs.copyFile(srcFile, dstFile)
        linked++
      } catch {
        // Prebuild doesn't exist for this architecture
      }
    }
  }

  return linked
}

async function linkIosAddons(addons, bareKitPath) {
  const addonsDir = path.join(bareKitPath, 'ios', 'addons')

  // Create arch directories
  for (const arch of Object.values(IOS_ARCH_MAP)) {
    await fs.mkdir(path.join(addonsDir, arch), { recursive: true })
  }

  let linked = 0

  for (const addon of addons.values()) {
    for (const [archSrc, archDst] of Object.entries(IOS_ARCH_MAP)) {
      const srcFile = path.join(
        addon.prebuildsDir,
        archSrc,
        `${addon.name}.bare`
      )
      const dstFile = path.join(
        addonsDir,
        archDst,
        `lib${addon.name}.${addon.version}.dylib`
      )

      try {
        await fs.access(srcFile)
        await fs.copyFile(srcFile, dstFile)
        linked++
      } catch {
        // Prebuild doesn't exist for this architecture
      }
    }
  }

  return linked
}

async function main() {
  console.log('🔗 Linking native Bare addons...\n')

  const nodeModules = await findNodeModules()
  console.log(`📦 node_modules: ${nodeModules}`)

  const bareKitPath = await findBareKitPath()
  if (!bareKitPath) {
    console.log(
      '⏭️  react-native-bare-kit not found, skipping (run again after install)'
    )
    return
  }
  console.log(`📱 bare-kit: ${bareKitPath}\n`)

  console.log('🔍 Scanning for native addons...')
  const addons = await findNativeAddons(nodeModules)
  console.log(`   Found ${addons.size} unique addons\n`)

  for (const addon of addons.values()) {
    console.log(`   - ${addon.name}@${addon.version}`)
  }

  console.log('\n📲 Linking Android addons...')
  const androidLinked = await linkAndroidAddons(addons, bareKitPath)
  console.log(`   Linked ${androidLinked} files`)

  console.log('\n🍎 Linking iOS addons...')
  const iosLinked = await linkIosAddons(addons, bareKitPath)
  console.log(`   Linked ${iosLinked} files`)

  console.log('\n✅ Done!')
}

main().catch((err) => {
  console.error('❌ Error:', err.message)
  process.exit(1)
})

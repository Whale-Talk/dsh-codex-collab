/**
 * 插件商店可发现性元数据守卫：
 *  - index.json = DSH plugin-market（「发现」标签页）索引格式 v1；
 *  - locale/en.json + locale/zh.json + icon = DSH 插件管理器显示元数据（bundle 与 bridge 行各自导出）；
 *  - package.json 的 exports/files/keywords 与 Codex 插件 manifest 的关键词。
 * 跑法: node --test test/market-metadata.test.mjs
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'))
const pkg = readJson('package.json')

test('插件索引 index.json：DSH plugin-market v1 字段完整，分类/标签/关键词可搜索', () => {
  const index = readJson('index.json')
  assert.equal(index.format, 1)
  assert.equal(typeof index.title.en, 'string')
  assert.ok(index.title.en.trim().length > 0)
  assert.ok(index.title.zh && index.title.zh.trim().length > 0)
  assert.ok(index.description && index.description.en && index.description.zh)

  const categories = index.metadata.categories
  const labels = index.metadata.labels
  for (const id of Object.keys(categories)) assert.ok(categories[id].title?.en, 'category ' + id + ' 需要 en title')
  for (const id of Object.keys(labels)) assert.ok(labels[id].title?.en, 'label ' + id + ' 需要 en title')

  assert.equal(Array.isArray(index.plugins), true)
  const plugin = index.plugins.find((p) => p.name === pkg.name)
  assert.ok(plugin, '索引必须列出本包 ' + pkg.name)
  assert.ok(plugin.title.en && plugin.title.zh)
  assert.ok(plugin.description.en && plugin.description.zh)
  assert.match(plugin.icon, /^https:\/\//, 'git/raw 索引都需要绝对 https 图标 URL')
  assert.ok(plugin.homepage.startsWith('https://'))
  assert.ok(plugin.repository.url.startsWith('https://'))
  assert.ok(typeof plugin.author === 'string' && plugin.author.trim() !== '')
  assert.ok(Object.hasOwn(categories, plugin.metadata.category), 'metadata.category 必须是已声明分类')
  assert.equal(new Set(plugin.metadata.labels).size, plugin.metadata.labels.length, '标签不可重复')
  for (const id of plugin.metadata.labels) assert.ok(Object.hasOwn(labels, id), '未声明的标签 id: ' + id)
  assert.ok(Array.isArray(plugin.metadata.keywords) && plugin.metadata.keywords.length >= 12, '关键词应足够丰富')

  assert.ok(Array.isArray(plugin.versions) && plugin.versions.length >= 3, '至少列 3 个有 engines 的版本')
  for (const v of plugin.versions) {
    assert.match(v.version, /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/)
    assert.equal(Number.isInteger(v.publishTimestamp), true)
    assert.ok(v.publishTimestamp > 0)
    assert.equal(v.source.type, 'npm')
    assert.ok(typeof v.engines.dsh === 'string' && v.engines.dsh.length > 0)
  }
  const sorted = [...plugin.versions].sort((a, b) => b.publishTimestamp - a.publishTimestamp)
  assert.equal(sorted[0].engines.dsh, pkg.engines.dsh, '最新条目的 engines.dsh 应与 package.json 一致')
})

test('插件管理器显示元数据：locale/en|zh + icon（bundle 与 bridge 行），exports/files 齐全', () => {
  const rootLocale = readJson('locale/en.json')
  const zhLocale = readJson('locale/zh.json')
  for (const [name, loc] of [['locale/en.json', rootLocale], ['locale/zh.json', zhLocale]]) {
    assert.ok(loc.meta && typeof loc.meta.title === 'string' && loc.meta.title.trim() !== '', name + ' meta.title')
    assert.ok(typeof loc.meta.description === 'string' && loc.meta.description.length > 40, name + ' meta.description')
    assert.equal(loc.meta.detail, undefined, name + ' 未声明 meta.detail（回退 README）')
  }
  const bridgeEn = readJson('bridge/locale/en.json')
  const bridgeZh = readJson('bridge/locale/zh.json')
  assert.ok(bridgeEn.meta.title && bridgeEn.meta.description)
  assert.ok(bridgeZh.meta.title && bridgeZh.meta.description)

  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /<svg[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
  assert.equal(/<script|<style|<text|<image|foreignObject|\son[a-z]+=/i.test(icon), false, 'icon 不得含脚本/样式/文本/外链')
  assert.ok(fs.statSync(path.join(root, 'icon.svg')).size <= 256 * 1024)

  assert.equal(pkg.icon, './icon.svg')
  for (const key of ['./icon', './locale/*.json', './bridge/locale/*.json', './bridge/icon']) {
    assert.ok(typeof pkg.exports[key] === 'string', 'exports 缺少 ' + key)
    const target = pkg.exports[key].replace('*', 'en')
    assert.ok(fs.existsSync(path.join(root, target)), key + ' -> ' + target + ' 不存在')
  }
  assert.ok(pkg.files.includes('icon.svg'))
  assert.ok(pkg.files.some((f) => f.startsWith('locale')))
  assert.ok(pkg.files.some((f) => f.startsWith('bridge')))
  assert.ok(pkg.keywords.length >= 20, 'npm keywords 应扩充')
  for (const kw of ['deepseek-harness', 'dsh-plugin', 'codex', 'mcp', 'subagent', 'code-review']) {
    assert.ok(pkg.keywords.includes(kw), 'npm keywords 缺少 ' + kw)
  }
  const codexManifest = readJson('codex-plugin/plugins/dsh/.codex-plugin/plugin.json')
  for (const kw of ['deepseek-harness', 'codex', 'mcp', 'subagent', 'code-review']) {
    assert.ok(codexManifest.keywords.includes(kw), 'Codex plugin keywords 缺少 ' + kw)
  }
})

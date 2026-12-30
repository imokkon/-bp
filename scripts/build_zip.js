#!/usr/bin/env node
/* 构建发布压缩包 猫娘bp.zip（本体运行所需的最小文件集）：
 *   bp模拟.html、css/style.css、js/*.js(7个)、assets/catgirl1.png、
 *   未删除角色的头像(52个)、双击启动.txt
 * 已删除角色（removed 标记）的头像不打包。
 * 用法：node scripts/build_zip.js   （只做 staging，压缩交给 PowerShell Compress-Archive）
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const STAGE = path.join(ROOT, 'output', 'build_staging');

// 发版打包前自动拉一份云端人工队分数到本地时间戳档案；失败不阻塞打包（可用 BP_SKIP_BACKUP=1 跳过）
if (!process.env.BP_SKIP_BACKUP) {
  try {
    const br = spawnSync(process.execPath, [path.join(__dirname, 'backup_team_scores.js')], {
      cwd: ROOT, timeout: 15000, encoding: 'utf8'
    });
    if (br.stdout) process.stdout.write(br.stdout);
    if (br.status !== 0) {
      const msg = ((br.stderr || '') + (br.error ? br.error.message : '')).trim();
      console.warn('人工队分数云备份失败（不影响本地打包）：' + msg);
    }
  } catch (e) {
    console.warn('人工队分数云备份异常（不影响本地打包）：' + (e && e.message ? e.message : e));
  }
}

const Data = require(path.join(ROOT, 'js', 'data.js'));
const keptAvatars = Data.RAW.roster.filter(function (c) { return !c.removed; }).map(function (c) { return c.avatar; });

function copy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });

// 启动器 + 样式
copy(path.join(ROOT, 'bp模拟.html'), path.join(STAGE, 'bp模拟.html'));
copy(path.join(ROOT, 'css', 'style.css'), path.join(STAGE, 'css', 'style.css'));

// js 全部（含 v2 子目录与新权重/默认覆盖）
function copyJsDir(srcDir, dstDir) {
  fs.readdirSync(srcDir, { withFileTypes: true }).forEach(function (e) {
    const sp = path.join(srcDir, e.name), dp = path.join(dstDir, e.name);
    if (e.isDirectory()) copyJsDir(sp, dp);
    else if (e.name.endsWith('.js')) copy(sp, dp);
  });
}
copyJsDir(path.join(ROOT, 'js'), path.join(STAGE, 'js'));

// 主图 + 未删除角色头像
copy(path.join(ROOT, 'assets', 'catgirl1.png'), path.join(STAGE, 'assets', 'catgirl1.png'));
keptAvatars.forEach(function (a) { copy(path.join(ROOT, a), path.join(STAGE, a)); });

// 双击启动说明
fs.writeFileSync(path.join(STAGE, '双击启动.txt'),
  '双击 bp模拟.html 即可启动猫娘BP 模拟器\n（用 Chrome / Edge 浏览器打开，无需安装任何东西）\n', 'utf8');

function countFiles(dir) {
  let n = 0;
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    if (e.isDirectory()) n += countFiles(path.join(dir, e.name));
    else n++;
  });
  return n;
}

console.log('staging 就绪：', countFiles(STAGE), '个文件（保留头像', keptAvatars.length, '个）');
console.log('staging 路径：', STAGE);

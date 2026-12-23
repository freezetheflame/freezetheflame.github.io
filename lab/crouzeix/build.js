'use strict';
// 把 core.js 内联进 index.html，生成单文件交付物 crouzeix-lab.html
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(dir, 'core.js'), 'utf8');
const tag = '<script src="core.js"></script>';
if (!html.includes(tag)) throw new Error('index.html 中找不到 core.js 的 script 标签');
if (core.includes('</script')) throw new Error('core.js 中含有 </script，无法安全内联');

const out = html.replace(tag, () => '<script>\n' + core + '</script>');
const dest = path.join(dir, 'crouzeix-lab.html');
fs.writeFileSync(dest, out);
console.log('已生成 ' + dest + '（' + (out.length / 1024).toFixed(1) + ' KB）');

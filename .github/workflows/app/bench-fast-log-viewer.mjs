// 基准测试：生成 100MB 日志，并测量“分块字节扫描建行索引”的耗时
import fs from 'node:fs';

const target = 'C:/Users/admin/WorkBuddy/2026-05-13-task-1/test-100mb.log';
const SIZE = 100 * 1024 * 1024;
const CHUNK = 4 * 1024 * 1024;

if (!fs.existsSync(target) || fs.statSync(target).size < SIZE - 4096) {
  console.log('生成 100MB 测试文件…');
  const t = performance.now();
  const fd = fs.openSync(target, 'w');
  const block = Buffer.alloc(1024 * 1024);
  let filled = 0, seq = 0;
  while (filled < SIZE) {
    const line = `2026-12-15 14:48:01.${String(seq % 1000).padStart(3, '0')} [INFO ] req=${seq} module=payment status=OK cost=${seq % 97}ms trace=8f3a9c2e4b7d1a60\n`;
    const b = Buffer.from(line);
    let p = 0;
    while (p + b.length <= block.length && filled + p + b.length <= SIZE) {
      b.copy(block, p); p += b.length; seq++;
    }
    if (p === 0) break;              // 剩余不足一整行，交给下面的补齐逻辑
    fs.writeSync(fd, block, 0, p, filled);
    filled += p;
  }
  fs.closeSync(fd);
  console.log(`生成完成 ${(SIZE / 1048576).toFixed(1)} MB，耗时 ${((performance.now() - t) / 1000).toFixed(2)}s`);
}
// 补齐到精确 100MB（尾部空行不影响基准）
if (fs.statSync(target).size < SIZE) {
  const fd = fs.openSync(target, 'a');
  fs.writeSync(fd, Buffer.alloc(SIZE - fs.statSync(target).size, 10));
  fs.closeSync(fd);
}

// 模拟浏览器中的索引过程：4MB 一块，逐字节找 '\n'
function benchmark(label) {
  const fd = fs.openSync(target, 'r');
  const buf = Buffer.allocUnsafe(CHUNK);
  const offsets = new Float64Array(1 << 20);
  let pos = 0, offCount = 1, chunkNo = 0;
  const t0 = performance.now();
  while (pos < SIZE) {
    const n = fs.readSync(fd, buf, 0, CHUNK, pos);
    const b = buf.subarray(0, n);
    for (let i = 0, len = b.length; i < len; i++) {
      if (b[i] === 10) {
        if (offCount === offsets.length) throw new Error('索引数组溢出，调大初始容量');
        offsets[offCount++] = pos + i + 1;
      }
    }
    pos += n; chunkNo++;
    if (chunkNo === 1) {
      console.log(`  首块 ${(CHUNK / 1048576).toFixed(0)}MB 完成：${((performance.now() - t0) / 1000).toFixed(3)}s`);
    }
  }
  const ms = performance.now() - t0;
  fs.closeSync(fd);
  console.log(`${label}: ${(ms / 1000).toFixed(3)}s · ${offCount.toLocaleString()} 行 · 吞吐 ${(SIZE / 1048576 / (ms / 1000)).toFixed(0)} MB/s`);
  return ms;
}

console.log(`\n文件大小 ${(fs.statSync(target).size / 1048576).toFixed(1)} MB`);
benchmark('第 1 次');
const runs = [benchmark('第 2 次'), benchmark('第 3 次')];
console.log(`\n热缓存平均：${((runs.reduce((a, b) => a + b, 0) / runs.length) / 1000).toFixed(3)}s  → 目标 5s 内 ${((runs.reduce((a, b) => a + b, 0) / runs.length) < 5000 ? '✅ 达标' : '❌ 未达标')}`);

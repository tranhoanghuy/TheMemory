// Chương trình ZIP có sẵn của máy, để kiểm với tệp không do mã của mình tạo ra: zip và unzip, còn Windows thì dùng tar.exe đi kèm (bsdtar)
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tar = process.platform === 'win32' && join(process.env.SystemRoot ?? 'C:/Windows', 'System32/tar.exe')
/** Nén các mục trong thư mục dir vào tệp out, có nén deflate
 * @param {string} out @param {string} dir @param {string[]} what */
export const makeZip = (out, dir, what) => { if (tar) execFileSync(tar, ['-a', '-cf', out, ...what], { cwd: dir }); else execFileSync('zip', ['-qr9', out, ...what], { cwd: dir }) }
/** Giải thử toàn bộ, kiểm cả mã CRC
 * @param {string} file @returns {boolean} */
export const zipOk = file => (tar ? spawnSync(tar, ['-xf', file], { cwd: mkdtempSync(join(tmpdir(), 'giai-')) }) : spawnSync('unzip', ['-t', file])).status === 0
/** @param {string} file @param {string} path @returns {Buffer} */
export const zipRead = (file, path) => tar ? execFileSync(tar, ['-xOf', file, path]) : execFileSync('unzip', ['-p', file, path])

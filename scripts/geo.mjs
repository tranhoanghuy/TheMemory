// Danh sách thành phố để đổi GPS thành tên nơi chốn ngay trên máy chủ, không gửi vị trí cho bên thứ ba.
// Dữ liệu: GeoNames cities15000 (CC BY 4.0). Dùng: node scripts/geo.mjs cities15000.txt
import { readFile, writeFile } from 'node:fs/promises'
const VN = { 'Hanoi': 'Hà Nội', 'Ho Chi Minh City': 'TP. Hồ Chí Minh', 'Da Nang': 'Đà Nẵng', 'Haiphong': 'Hải Phòng', 'Hue': 'Huế', 'Da Lat': 'Đà Lạt', 'Dalat': 'Đà Lạt', 'Hoi An': 'Hội An', 'Can Tho': 'Cần Thơ', 'Sa Pa': 'Sa Pa', 'Sapa': 'Sa Pa', 'Ha Long': 'Hạ Long', 'Qui Nhon': 'Quy Nhơn', 'Mui Ne': 'Mũi Né', 'Phu Quoc': 'Phú Quốc', 'Sa Dec': 'Sa Đéc', 'Dien Bien Phu': 'Điện Biên Phủ' }
const SKIP = /^(Vinhomes|Ecopark|Long Bien|Ba Dinh|Hoang Cau|Quang Minh$|Bo$)/ // khu dân cư, quận: lấy tên thành phố thay thế
const rows = (await readFile(process.argv[2], 'utf8')).split('\n').filter(Boolean).map(l => l.split('\t'))
  .filter(f => f[7] !== 'PPLX' && !(f[8] === 'VN' && SKIP.test(f[1]))) // bỏ phường, khu phố
  .map(f => [f[8] === 'VN' ? VN[f[1]] ?? f[1] : f[1], +(+f[4]).toFixed(3), +(+f[5]).toFixed(3), f[8]])
for (const r of rows) if (r[3] === 'VN') r[0] = r[0].replace(/Ð/g, 'Đ').replace(/ð/g, 'đ') // GeoNames gõ nhầm chữ eth của tiếng Iceland
await writeFile('server/data/cities.json', JSON.stringify(rows))
console.log(rows.length, 'thành phố.', rows.filter(r => r[3] === 'VN').slice(0, 400).map(r => r[0]).filter(n => !/[^\x00-\x7F]/.test(n)).slice(0, 60).join(', '))

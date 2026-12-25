import type { Note } from '#shared/types/api'
import samples from './samples.json'

// Dữ liệu mẫu cho trang /demo
export const people = ['Người này', 'Người kia']
export const reel = { title: 'Những ngày đi xa', reason: 'Cuộn mẫu' }

type Row = [date: string, place: string, alt: string, a?: string, b?: string]
const rows: Row[] = [
  ['2024-03-14', 'Vịnh', 'Vịnh nước xanh giữa hai vách đá, nhìn từ trên cao', 'Leo hai tiếng. Lên tới nơi thì quên mỏi.', 'Quên mỏi là vì mình đeo cả hai ba lô.'],
  ['2024-03-15', 'Vách đá đỏ', 'Vách đá đỏ rực dưới mây lúc hoàng hôn', 'Đợi đúng mười phút nắng.'],
  ['2024-03-16', 'Trại tuyết', 'Lều vàng trên tuyết, phía sau là núi', undefined, 'Đêm đó lạnh nhất từ trước tới giờ. Mà ngủ ngon.'],
  ['2024-03-17', 'Thác lớn', 'Thác nước đổ xuống thung lũng phủ rêu'],
  ['2024-03-17', 'Bờ hồ', 'Hồ xanh trải dài sau hàng thông', 'Chụp tới ba lần mới thẳng.', 'Vẫn chưa thẳng đâu.'],
  ['2024-03-18', 'Suối', 'Suối chảy qua phiến đá giữa rừng'],
  ['2024-03-18', 'Khe đá', 'Khe núi nhiều đá, xa xa có dòng thác', 'Trượt chân ở đúng chỗ này.'],
  ['2024-03-19', 'Đèo', 'Dãy núi đá dưới trời xanh đậm'],
  ['2024-03-20', 'Phố cũ', 'Con phố lát đá giữa hai dãy nhà gạch', 'Sáng sớm, cả phố chỉ có hai đứa.', 'Với một chú bán bánh mì.'],
  ['2024-03-21', 'Đồi cỏ', 'Đường mòn uốn qua sườn đồi xanh trong sương'],
  ['2024-03-22', 'Chân núi', 'Vách núi lớn soi xuống mặt nước', undefined, 'Đứng đây lâu lắm, không ai nói gì.'],
  ['2024-03-23', 'Kênh', 'Dãy nhà nhiều màu bên con kênh', 'Suýt lỡ chuyến thuyền.'],
  ['2024-04-02', 'Nhà', 'Ấm trà thủy tinh bên lọ hoa vàng', 'Ấm trà mua ở chợ, về tới nhà vẫn nguyên.'],
  ['2024-04-05', 'Nhà', 'Chú chó đen con ngồi trên sàn gỗ, ngước nhìn lên', 'Ngày đầu tiên về nhà.', 'Nó cắn dép mình ngay tối hôm đó.'],
  ['2024-04-07', 'Bếp', 'Thớt gỗ với hành tím và rau mùi'],
  ['2024-04-07', 'Bếp', 'Bát trắng đầy quả mâm xôi', undefined, 'Để dành cho người kia, mà ăn hết mất.'],
  ['2024-04-10', 'Quán quen', 'Tách cà phê trên quầy gỗ cạnh mấy tờ hóa đơn', 'Bàn trong góc, như mọi khi.'],
  ['2024-04-12', 'Nhà ông', 'Đôi tay lớn tuổi đang chơi đàn piano', 'Ông đàn lại bài cũ.', 'Mình quay lén được một đoạn.'],
]

export const memories: Slide[] = samples.map((s, i) => {
  const [date, place, alt, a, b] = rows[i] ?? ['2024-04-12', 'Chưa rõ nơi', `Ảnh số ${i + 1}`]
  const notes: Note[] = []
  if (a) notes.push({ by: 0, text: a })
  if (b) notes.push({ by: 1, text: b })
  return { id: s.name, no: i + 1, w: s.w, h: s.h, blur: s.blur, credit: s.credit,
    sm: `/samples/${s.name}-sm.webp`, hi: `/samples/${s.name}-hi.webp`, date, place, alt, notes, by: 0, favorite: false }
})

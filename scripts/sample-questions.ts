import type { ImportColumn } from "../src/lib/import/rows";

type Row = Partial<Record<ImportColumn, string | number>>;
const mcq = (chapter: string, level: number, statement: string, opts: [string, string, string, string], answer: "A" | "B" | "C" | "D", explanation: string): Row =>
  ({ type: "mcq", chapter, level, statement, a: opts[0], b: opts[1], c: opts[2], d: opts[3], answer, explanation });
const tf = (chapter: string, level: number, statement: string, parts: [string, string, string, string], answer: string, explanation: string): Row =>
  ({ type: "tf", chapter, level, statement, a: parts[0], b: parts[1], c: parts[2], d: parts[3], answer, explanation });
const num = (chapter: string, level: number, statement: string, answer: number, tolerance: number, tolerance_type: "abs" | "rel", unit: string, explanation: string): Row =>
  ({ type: "numeric", chapter, level, statement, answer, tolerance, tolerance_type, unit, explanation });

/** 20 cau mau: 10 trac nghiem, 5 dung/sai, 5 dap an so. Lay g = 10 m/s^2 neu de khong noi khac. */
export const SAMPLE_QUESTIONS: Row[] = [
  mcq("mo-dau", 1, "Đơn vị đo khối lượng trong hệ SI là", ["gam (g)", "kilôgam (kg)", "niutơn (N)", "pound (lb)"], "B", "Trong hệ SI, khối lượng có đơn vị là kilôgam (kg)."),
  mcq("dong-hoc", 1, "Đơn vị của gia tốc trong hệ SI là", ["$\\mathrm{m/s}$", "$\\mathrm{m/s^2}$", "$\\mathrm{km/h}$", "$\\mathrm{N}$"], "B", "Gia tốc $a=\\dfrac{\\Delta v}{\\Delta t}$ nên đơn vị là $\\mathrm{m/s^2}$."),
  mcq("dong-hoc", 2, "Một vật chuyển động thẳng đều với tốc độ $5\\,\\mathrm{m/s}$. Quãng đường vật đi được trong $10\\,\\mathrm{s}$ là", ["$5\\,\\mathrm{m}$", "$10\\,\\mathrm{m}$", "$50\\,\\mathrm{m}$", "$100\\,\\mathrm{m}$"], "C", "$s=vt=5\\cdot 10=50\\,\\mathrm{m}$."),
  mcq("dong-hoc", 3, "Một vật rơi tự do không vận tốc đầu trong $3\\,\\mathrm{s}$, lấy $g=10\\,\\mathrm{m/s^2}$. Độ cao thả vật là", ["$30\\,\\mathrm{m}$", "$45\\,\\mathrm{m}$", "$60\\,\\mathrm{m}$", "$90\\,\\mathrm{m}$"], "B", "$h=\\dfrac12 g t^2=\\dfrac12\\cdot 10\\cdot 3^2=45\\,\\mathrm{m}$."),
  mcq("dong-luc-hoc", 1, "Theo định luật I Newton, nếu hợp lực tác dụng lên vật bằng 0 thì vật", ["luôn đứng yên", "đứng yên hoặc chuyển động thẳng đều", "chuyển động nhanh dần đều", "chuyển động tròn đều"], "B", "Hợp lực bằng 0 thì gia tốc bằng 0: vật giữ nguyên trạng thái đứng yên hoặc chuyển động thẳng đều."),
  mcq("dong-luc-hoc", 2, "Lực $10\\,\\mathrm{N}$ tác dụng lên vật khối lượng $2\\,\\mathrm{kg}$ (bỏ qua ma sát). Gia tốc của vật là", ["$0{,}2\\,\\mathrm{m/s^2}$", "$5\\,\\mathrm{m/s^2}$", "$12\\,\\mathrm{m/s^2}$", "$20\\,\\mathrm{m/s^2}$"], "B", "$a=\\dfrac{F}{m}=\\dfrac{10}{2}=5\\,\\mathrm{m/s^2}$."),
  mcq("nang-luong", 2, "Động năng của vật khối lượng $2\\,\\mathrm{kg}$ chuyển động với tốc độ $3\\,\\mathrm{m/s}$ là", ["$3\\,\\mathrm{J}$", "$6\\,\\mathrm{J}$", "$9\\,\\mathrm{J}$", "$18\\,\\mathrm{J}$"], "C", "$W_{\\text{đ}}=\\dfrac12 mv^2=\\dfrac12\\cdot 2\\cdot 3^2=9\\,\\mathrm{J}$."),
  mcq("nang-luong", 2, "Một động cơ thực hiện công $600\\,\\mathrm{J}$ trong $20\\,\\mathrm{s}$. Công suất của động cơ là", ["$3\\,\\mathrm{W}$", "$30\\,\\mathrm{W}$", "$300\\,\\mathrm{W}$", "$12000\\,\\mathrm{W}$"], "B", "$P=\\dfrac{A}{t}=\\dfrac{600}{20}=30\\,\\mathrm{W}$."),
  mcq("dong-luong", 2, "Động lượng của vật khối lượng $0{,}5\\,\\mathrm{kg}$ chuyển động với tốc độ $4\\,\\mathrm{m/s}$ là", ["$0{,}125\\,\\mathrm{kg\\cdot m/s}$", "$2\\,\\mathrm{kg\\cdot m/s}$", "$8\\,\\mathrm{kg\\cdot m/s}$", "$20\\,\\mathrm{kg\\cdot m/s}$"], "B", "$p=mv=0{,}5\\cdot 4=2\\,\\mathrm{kg\\cdot m/s}$."),
  mcq("chuyen-dong-tron", 2, "Chất điểm chuyển động tròn đều với chu kì $T=2\\,\\mathrm{s}$. Tốc độ góc của chất điểm là", ["$\\pi/2\\,\\mathrm{rad/s}$", "$\\pi\\,\\mathrm{rad/s}$", "$2\\pi\\,\\mathrm{rad/s}$", "$4\\pi\\,\\mathrm{rad/s}$"], "B", "$\\omega=\\dfrac{2\\pi}{T}=\\dfrac{2\\pi}{2}=\\pi\\,\\mathrm{rad/s}$."),

  tf("dong-luc-hoc", 2, "Vật khối lượng $m$ đặt trên mặt phẳng ngang nhẵn, ban đầu đứng yên, chịu lực kéo ngang $F$ không đổi.",
    ["Vật chuyển động thẳng nhanh dần đều.", "Gia tốc của vật tỉ lệ nghịch với khối lượng $m$.", "Vận tốc của vật không đổi theo thời gian.", "Nếu $F$ ngừng tác dụng, vật dừng lại ngay lập tức."], "ĐĐSS",
    "a) Đúng: $a=F/m$ không đổi. b) Đúng. c) Sai: vận tốc tăng đều. d) Sai: mặt nhẵn nên vật chuyển động thẳng đều với vận tốc đã đạt."),
  tf("dong-hoc", 3, "Ném một vật thẳng đứng lên cao, bỏ qua sức cản của không khí.",
    ["Ở điểm cao nhất vận tốc của vật bằng 0.", "Ở điểm cao nhất gia tốc của vật bằng 0.", "Gia tốc của vật có độ lớn không đổi trong suốt chuyển động.", "Thời gian đi lên lớn hơn thời gian rơi xuống vị trí ném."], "ĐSĐS",
    "a) Đúng. b) Sai: gia tốc luôn bằng $g$. c) Đúng. d) Sai: hai khoảng thời gian bằng nhau."),
  tf("nang-luong", 4, "Vật trượt không ma sát từ đỉnh xuống chân mặt phẳng nghiêng.",
    ["Cơ năng của vật được bảo toàn.", "Thế năng giảm, động năng tăng.", "Trọng lực sinh công âm.", "Tốc độ ở chân dốc không phụ thuộc vào khối lượng của vật."], "ĐĐSĐ",
    "Chỉ trọng lực sinh công (dương) nên cơ năng bảo toàn: $mgh=\\tfrac12 mv^2\\Rightarrow v=\\sqrt{2gh}$, không phụ thuộc $m$."),
  tf("chuyen-dong-tron", 3, "Chất điểm chuyển động tròn đều.",
    ["Vectơ vận tốc có hướng thay đổi theo thời gian.", "Gia tốc của chất điểm bằng 0.", "Gia tốc hướng vào tâm quỹ đạo.", "Tốc độ góc tỉ lệ nghịch với chu kì."], "ĐSĐĐ",
    "Tốc độ không đổi nhưng hướng vận tốc đổi nên có gia tốc hướng tâm $a=v^2/r$; $\\omega=2\\pi/T$."),
  tf("bien-dang", 2, "Lò xo treo vật, trong giới hạn đàn hồi.",
    ["Độ lớn lực đàn hồi tỉ lệ thuận với độ biến dạng.", "Độ cứng $k$ của lò xo phụ thuộc vào khối lượng vật treo.", "Độ cứng $k$ có đơn vị là $\\mathrm{N/m}$.", "Lực đàn hồi cùng chiều với chiều biến dạng."], "ĐSĐS",
    "Định luật Hooke: $F=k|\\Delta l|$; $k$ chỉ phụ thuộc lò xo; lực đàn hồi ngược chiều biến dạng."),

  num("dong-hoc", 2, "Xe bắt đầu chuyển động từ trạng thái nghỉ với gia tốc $2\\,\\mathrm{m/s^2}$. Quãng đường xe đi được sau $5\\,\\mathrm{s}$ là bao nhiêu?", 25, 0.1, "abs", "m", "$s=\\tfrac12 at^2=\\tfrac12\\cdot 2\\cdot 5^2=25\\,\\mathrm{m}$."),
  num("dong-luc-hoc", 4, "Vật khối lượng $2\\,\\mathrm{kg}$ trượt trên mặt phẳng ngang, hệ số ma sát trượt $0{,}2$, chịu lực kéo ngang $10\\,\\mathrm{N}$. Lấy $g=10\\,\\mathrm{m/s^2}$. Tính gia tốc của vật.", 3, 0.05, "abs", "m/s²", "$F_{ms}=\\mu mg=0{,}2\\cdot 2\\cdot 10=4\\,\\mathrm{N}$; $a=\\dfrac{F-F_{ms}}{m}=\\dfrac{10-4}{2}=3\\,\\mathrm{m/s^2}$."),
  num("nang-luong", 3, "Nâng đều một vật $5\\,\\mathrm{kg}$ lên cao $4\\,\\mathrm{m}$, lấy $g=10\\,\\mathrm{m/s^2}$. Tính công của lực nâng.", 200, 1, "abs", "J", "Nâng đều nên $F=mg=50\\,\\mathrm{N}$; $A=Fs=50\\cdot 4=200\\,\\mathrm{J}$."),
  num("chuyen-dong-tron", 3, "Chất điểm chuyển động tròn đều trên đường tròn bán kính $0{,}5\\,\\mathrm{m}$ với tốc độ $2\\,\\mathrm{m/s}$. Tính gia tốc hướng tâm.", 8, 0.1, "abs", "m/s²", "$a_{ht}=\\dfrac{v^2}{r}=\\dfrac{2^2}{0{,}5}=8\\,\\mathrm{m/s^2}$."),
  num("bien-dang", 3, "Lò xo có độ cứng $100\\,\\mathrm{N/m}$ treo vật $0{,}5\\,\\mathrm{kg}$ đứng yên, $g=10\\,\\mathrm{m/s^2}$. Tính độ giãn của lò xo theo cm (sai số cho phép 2%).", 5, 2, "rel", "cm", "$k\\Delta l=mg\\Rightarrow \\Delta l=\\dfrac{0{,}5\\cdot 10}{100}=0{,}05\\,\\mathrm{m}=5\\,\\mathrm{cm}$."),
];

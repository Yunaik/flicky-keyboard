/** Simplified characters that are common traditional ones too, and stay as they are outside the words below. */
const SAME = '制了家出回面同系合表向注千克致才只台板志累借曲困折伙秋胡舍症冬卷蒙谷朱旋御姜卜挽刮漓芸栗蔑肴霉沈';
/** The usual form in Taiwan where Unicode names another one first, or none. */
const COMMONEST: Partial<Record<string, string>> = {
  么: '麼', 当: '當', 复: '復', 里: '裡', 历: '歷', 尽: '盡', 冲: '衝', 干: '幹', 采: '採', 苏: '蘇', 恶: '惡', 钟: '鐘', 奖: '獎', 启: '啟', 墙: '牆', 荡: '蕩', 纤: '纖', 绣: '繡', 锈: '鏽',
  线: '線', 录: '錄', 药: '藥', 壳: '殼', 坝: '壩', 蕴: '蘊', 竖: '豎', 钩: '鉤', 绷: '繃', 厕: '廁', 鳄: '鱷', 酝: '醞', 赝: '贗', 净: '淨', 凄: '淒', 蝎: '蠍', 羡: '羨', 眯: '瞇', 灶: '灶', 卧: '臥',
  侄: '姪', 碱: '鹼', 棱: '稜', 痹: '痺', 粘: '黏', 涌: '湧',
};
/** Words whose characters have another form than usual, simplified and traditional. */
const WORDS = new Map(`
头发頭髮 理发理髮 白发白髮 长发長髮 短发短髮 剪发剪髮 发型髮型 毛发毛髮 金发金髮 关系關係 联系聯繫 维系維繫 面条麵條 面包麵包 面粉麵粉 方便面方便麵 拉面拉麵 皇后皇后 王后王后 太后太后
干净乾淨 饼干餅乾 干燥乾燥 干杯乾杯 干旱乾旱 干脆乾脆 若干若干 干涉干涉 干扰干擾 日历日曆 农历農曆 公历公曆 批准批准 准许准許 不准不准 细致細緻 精致精緻 复杂複雜 复印複印 重复重複 复制複製 复数複數
答复答覆 回复回覆 反复反覆 覆盖覆蓋 公里公里 里程里程 英里英里 海里海里 千里千里 万里萬里 邻里鄰里 台风颱風 一只一隻 两只兩隻 几只幾隻 手表手錶 钟表鐘錶 冲洗沖洗 松树松樹 词汇詞彙 汇报彙報
肮脏骯髒 长征長征 远征遠征 征服征服 出征出征 借口藉口 凭借憑藉 占卜占卜 萝卜蘿蔔 丑闻醜聞 谷物穀物 稻谷稻穀 五谷五穀 余下餘下 树干樹幹 秋千鞦韆 困了睏了 刮风颳風 制造製造 制作製作 研制研製 制度制度 旅游旅遊 游戏遊戲 导游導遊 游客遊客 游行遊行 游玩遊玩 周游周遊
漫游漫遊 梦游夢遊 郊游郊遊 巡游巡遊 西游西遊 春游春遊 畅游暢遊 出游出遊 神游神遊 夜游夜遊 一游一遊 日游日遊 驾游駕遊 助游助遊 网游網遊 遨游遨遊 傲游傲遊 境游境遊 游荡遊蕩 游艇遊艇 游览遊覽 游乐遊樂 游历遊歷
游记遊記 游侠遊俠 游船遊船 游说遊說 游人遊人 游子遊子 游走遊走 游园遊園 游牧遊牧 风干風乾 晾干晾乾 干妈乾媽 干爹乾爹 干粮乾糧 干枯乾枯 干涸乾涸 干系干係 干洗乾洗 干性乾性 干菜乾菜 干涩乾澀 干预干預
口干口乾 烘干烘乾 相干相干 晒干曬乾 擦干擦乾 腐干腐乾 肉干肉乾 干干净净乾乾淨淨 一干二净一乾二淨 不干胶不乾膠 天后天后 胡须鬍鬚 胡子鬍子 百里百里 特里特里 马里馬里 里皮里皮 里克里克 里奇里奇
征兵徵兵 征战征戰 征途征途 征程征程 批复批覆 汇编彙編 汇集彙集 汇总彙總 冲泡沖泡 冲淡沖淡 冲剂沖劑 冲刷沖刷 冲印沖印 冲绳沖繩 冲凉沖涼 林冲林沖 令狐冲令狐沖 尽管儘管 尽快儘快 尽早儘早 尽可能儘可能 尽量盡量
范冰冰范冰冰 范伟范偉 范尼范尼 范县范縣 范德萨范德薩 范甘迪范甘迪 范晓萱范曉萱 范志毅范志毅 范玮琪范瑋琪 云云云云 青松青松 雪松雪松 松柏松柏 松林松林 松岭松嶺 松江松江 松鼠松鼠 松子松子 武松武松 岩松岩松
松花松花 拉松拉松 克松克松 劲松勁松 小松小松 松岛松島 别致別緻 景致景緻 雅致雅緻 标致標緻 炮制炮製 烹制烹製 配制配製 木制木製 仿制仿製 缝制縫製 绘制繪製 录制錄製 精制精製 特制特製 定制定製 制片製片 制品製品
北斗北斗 斗篷斗篷 泰斗泰斗 漏斗漏斗 烟斗煙斗 阿斗阿斗 卷发捲髮 卷起捲起 卷曲捲曲 卷入捲入 席卷席捲 龙卷龍捲 卷土捲土 卷烟捲煙 浓郁濃郁 小丑小丑 咸阳咸陽 郎咸郎咸 舍得捨得 舍不得捨不得 割舍割捨 取舍取捨 舍弃捨棄
舍身捨身 施舍施捨 不舍不捨 几天后幾天後 松下松下 制版製版 制备製備 制图製圖 制冷製冷 制剂製劑 制假製假 制鞋製鞋 制程製程 制成製成 制药製藥 制皮製皮 烧制燒製
摄制攝製 试制試製 自制自製 自制力自制力 腌制醃製 印制印製 预制預製 调制調製 订制訂製 监制監製 抑制剂抑制劑 合并合併 兼并兼併 吞并吞併 购并購併 并购併購 并入併入 并发症併發症 并发併發 脑海里腦海裡 冲冲沖沖
`.trim().split(/\s+/).map((pair) => [pair.slice(0, pair.length / 2), pair.slice(pair.length / 2)] as const));
const LONGEST = 4;

/** The traditional form of simplified text; variants are the forms that Unicode names for each character. */
export function traditional(text: string, variants: Map<string, string[]>): string {
  let written = '';
  for (let at = 0; at < text.length;) {
    const lengths = Array.from({ length: LONGEST - 1 }, (_, i) => LONGEST - i);
    const length = lengths.find((count) => WORDS.has(text.slice(at, at + count)));
    const char = String.fromCodePoint(text.codePointAt(at) as number);
    written += length === undefined ? formOf(char, variants) : WORDS.get(text.slice(at, at + length)) as string;
    at += length ?? char.length;
  }
  return written;
}

function formOf(char: string, variants: Map<string, string[]>): string {
  if (SAME.includes(char)) return char;
  const forms = (variants.get(char) ?? []).map((code) => String.fromCodePoint(Number.parseInt(code.slice(2), 16)));
  return COMMONEST[char] ?? forms.find((form) => form !== char) ?? char;
}

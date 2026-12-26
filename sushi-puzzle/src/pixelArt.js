/**
 * 2Dドット絵（ピクセルアート）スプライト生成・描画モジュール
 * - すべての寿司ネタ・お皿・板前・お客さん・エフェクトをドット絵でオフスクリーン生成して高速描画します
 * - 将来的に外部のドット絵PNG画像へ差し替えたい場合も、sprites[key] を Image に置き換えるだけで対応可能です
 */
(function (global) {
  const SushiGame = (global.SushiGame = global.SushiGame || {});

  // 寿司ネタ定義（全7種）
  const SUSHI_TYPES = {
    maguro: { id: "maguro", name: "マグロ", plateColor: "#e84a5f", plateDark: "#a62639", plateLight: "#ff8c9b" },
    salmon: { id: "salmon", name: "サーモン", plateColor: "#ff8c42", plateDark: "#c45616", plateLight: "#ffbe8f" },
    ebi: { id: "ebi", name: "エビ", plateColor: "#ff6b9d", plateDark: "#b83260", plateLight: "#ffa8c6" },
    tamago: { id: "tamago", name: "玉子", plateColor: "#ffd23f", plateDark: "#c4940e", plateLight: "#ffeb99" },
    onigiri: { id: "onigiri", name: "おにぎり", plateColor: "#4ea8de", plateDark: "#246a99", plateLight: "#9ad1f5" },
    kappa: { id: "kappa", name: "かっぱ巻き", plateColor: "#2ec4b6", plateDark: "#148076", plateLight: "#86e8de" },
    ikura: { id: "ikura", name: "イクラ軍艦", plateColor: "#9b5de5", plateDark: "#5e2ca5", plateLight: "#cca8ff" },
  };

  // ドット絵カラーパレット（共通文字コード）
  const BASE_PALETTE = {
    ".": null, // 透明
    "k": "#2b1d17", // 濃い輪郭線（こげ茶黒）
    "w": "#fffdf7", // 白（シャリ・服）
    "g": "#e2d9c8", // シャリの影
    "n": "#233038", // 海苔
    "N": "#384b54", // 海苔ハイライト
    // マグロ
    "r": "#e63946",
    "R": "#b51f2b",
    "p": "#ff858d",
    // サーモン
    "o": "#ff7a33",
    "O": "#d95614",
    "s": "#ffd4b8",
    // エビ
    "e": "#ff5252",
    "E": "#c42b2b",
    "f": "#ffe3e3",
    // 玉子
    "y": "#ffd43b",
    "Y": "#e0a200",
    "l": "#fff099",
    // おにぎり具
    "u": "#ff3b6b",
    // きゅうり
    "c": "#2ecc71",
    "C": "#1e8e4e",
    "v": "#b7f7cc",
    // イクラ
    "i": "#ff5722",
    "I": "#c42f08",
    "h": "#ffba99",
    // 肌・髪・服
    "S": "#ffd9b3", // 肌
    "D": "#e8b384", // 肌影
    "B": "#ff8e9e", // ほっぺ
    "H": "#3b2820", // 髪
    "a": "#2c3e50", // 紺（襟）
    "t": "#ff6b6b", // ハート・赤アクセント
    "z": "#ffe066", // 星・黄色
  };

  // 16x16 寿司ネタ単体のドット絵（お皿の上に載せる）
  const SUSHI_PATTERNS = {
    maguro: [
      "................",
      "................",
      "....kkkkkkkk....",
      "..kkpprrrrrrkk..",
      ".kprrrrrrrrrrRk.",
      ".krrrrpprrrrrRk.",
      ".kRRRRrrrrrrRRk.",
      "..kkRRRRRRRRkk..",
      "..kwkkkkkkkkwk..",
      "..kwwwwwwwwwwk..",
      "..kgwwwwwwwwgk..",
      "...kggggggggk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
    salmon: [
      "................",
      "................",
      "....kkkkkkkk....",
      "..kkoosooosokk..",
      ".koosooosooosOk.",
      ".kosooosooosOOk.",
      ".kOOsOOOsOOOsOk.",
      "..kkOOOOOOOOkk..",
      "..kwkkkkkkkkwk..",
      "..kwwwwwwwwwwk..",
      "..kgwwwwwwwwgk..",
      "...kggggggggk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
    ebi: [
      "................",
      "...........kkk..",
      "....kkkkkkkEek..",
      "..kkeeffeeeeek..",
      ".keffeeffeeeEk..",
      ".kefeeffeeeEkk..",
      ".kEEffEEffEEk...",
      "..kkEEEEEEEEk...",
      "..kwkkkkkkkk....",
      "..kwwwwwwwwk....",
      "..kgwwwwwwgk....",
      "...kggggggk.....",
      "....kkkkkk......",
      "................",
      "................",
      "................",
    ],
    tamago: [
      "................",
      "................",
      "...kkkkkkkkkk...",
      "..klllynnnyllk..",
      ".klyyyynNnyyyyk.",
      ".kyyyyyNNnyyyYk.",
      ".kYYYYynnnyYYYk.",
      "..kkYYknnnyYkk..",
      "..kwwkknnnywwk..",
      "..kwwwknnnywwk..",
      "..kgwwknnnywgk..",
      "...kggknnnggk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
    onigiri: [
      "................",
      "......kkkk......",
      ".....kwwwwk.....",
      "....kwwwwwwk....",
      "...kwwwuuwwwk...",
      "...kwwwuuwwwk...",
      "..kwwwwwwwwwwk..",
      "..kwwwwwwwwwwk..",
      ".kwwwknnnnkwwwk.",
      ".kwwwknNNnkwwwk.",
      ".kwwgknnnnkggwk.",
      ".kgggknnnnkgggk.",
      "..kkkknnnnkkkk..",
      "......kkkk......",
      "................",
      "................",
    ],
    kappa: [
      "................",
      "................",
      "....kkkkkkkk....",
      "...knnnnnnnnk...",
      "..knNwwwwwwnnk..",
      "..knwwccccwwnk..",
      "..knwccvvccwnk..",
      "..knwccvvccwnk..",
      "..knwwcCCcwwnk..",
      "..knNwwwwwwnnk..",
      "...knnnnnnnnk...",
      "...knnnnnnnnk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
    ikura: [
      "................",
      "................",
      "....kkkkkkkk....",
      "...kihiihihik...",
      "..kihiIihiiIik..",
      "..kiIihiIihiIk..",
      "..kknnnnnnnnkk..",
      "..knNnnnnnnnNk..",
      "..knnnnnnnnnnk..",
      "..knnnnnnnnnnk..",
      "...knnnnnnnnk...",
      "...knnnnnnnnk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
  };

  // 16x16 ドット絵お皿テンプレート（'P'=メイン色, 'Q'=暗い縁, 'L'=明るいハイライト）
  const PLATE_PATTERN = [
    "................",
    "....kkkkkkkk....",
    "..kkLLLLLLLLkk..",
    ".kLLPPPPPPPPLLk.",
    ".kLPPwwwwwwPPLk.",
    "kLPwwwwwwwwwwPLk",
    "kLPwwwwwwwwwwPLk",
    "kLPwwwwwwwwwwPLk",
    "kLPwwwwwwwwwwPLk",
    "kQPwwwwwwwwwwPQk",
    "kQQPPwwwwwwPPQQk",
    ".kQQPPPPPPPPQQk.",
    ".kQQQQPPPPQQQQk.",
    "..kkQQQQQQQQkk..",
    "....kkkkkkkk....",
    "................",
  ];

  // 16x16 板前さん（通常 / 握りアクション）
  const CHEF_IDLE = [
    "....kkkkkkkk....",
    "...kHHHHHHHHk...",
    "..kwwwwwwwwwwk..",
    "..krwwwwwwwwrk..",
    "..kSSSSSSSSSSk..",
    "..kSSkSSSSkSSk..",
    "..kSBSSSSSSBSk..",
    "..kSSSSkkSSSSk..",
    "...kDSSSSSSDk...",
    "..kkwwwwwwwwkk..",
    ".kwwkawwwwakwwk.",
    ".kwwkkawwakkwwk.",
    ".kwwwwwkkwwwwwk.",
    ".kSSwwwwwwwwSSk.",
    "..kkwwwwwwwwkk..",
    "....kkkkkkkk....",
  ];

  const CHEF_ACTION = [
    "....kkkkkkkk....",
    "...kHHHHHHHHk...",
    "..kwwwwwwwwwwk..",
    "..krwwwwwwwwrk..",
    "..kSSSSSSSSSSk..",
    "..kSkkSSSSkkSk..",
    "..kSBSSSSSSBSk..",
    "..kSSSSuuSSSSk..",
    "...kDSSSSSSDk...",
    ".kkkwwwwwwwwkkk.",
    "kSSkkawwwwakkSSk",
    ".kkkwwkaakwwkkk.",
    "..kwwwwkkwwwwk..",
    "..kwwwwwwwwwwk..",
    "..kkwwwwwwwwkk..",
    "....kkkkkkkk....",
  ];

  // 16x16 お客さん（通常 / 笑顔）'M'=髪色, 'C'=服色, 'X'=服影
  const CUSTOMER_NORMAL = [
    "....kkkkkkkk....",
    "...kMMMMMMMMk...",
    "..kMMMMMMMMMMk..",
    "..kMMSSSSSSMMk..",
    "..kMSSSSSSSSMk..",
    "..kSSkSSSSkSSk..",
    "..kSBSSSSSSBSk..",
    "..kSSSSkkSSSSk..",
    "...kDSSSSSSDk...",
    "..kkCCCCCCCCkk..",
    ".kCCwwCCCCwwCCk.",
    ".kCCCCCCCCCCCCk.",
    ".kCCXCCCCCCXCCk.",
    ".kXXXCCCCCCXXXk.",
    "..kkkkkkkkkkkk..",
    "................",
  ];

  const CUSTOMER_HAPPY = [
    "....kkkkkkkk....",
    "...kMMMMMMMMk...",
    "..kMMMMMMMMMMk..",
    "..kMMSSSSSSMMk..",
    "..kMSSSSSSSSMk..",
    "..kSkkSSSSkkSk..",
    "..kSBSSSSSSBSk..",
    "..kSSSkttukSSk..",
    "...kDSSSSSSDk...",
    ".kkkCCCCCCCCkkk.",
    "kSSkwwCCCCwwkSSk",
    ".kkkCCCCCCCCkkk.",
    "..kCXCCCCCCXCk..",
    "..kXXCCCCCCXXk..",
    "..kkkkkkkkkkkk..",
    "................",
  ];

  // 8x8 ドット絵エフェクト（ハート・星）
  const HEART_PATTERN = [
    ".kk..kk.",
    "kttkktkk",
    "ktpttttk",
    "kttttttk",
    ".kttttk.",
    "..kttk..",
    "...kk...",
    "........",
  ];

  const STAR_PATTERN = [
    "...kk...",
    "...kzk..",
    ".kkzzzkk",
    "kzzwzzzk",
    ".kkzzzkk",
    "..kzkzk.",
    "..k..k..",
    "........",
  ];

  // お客さんカラーバリエーション（6種類）
  const CUSTOMER_THEMES = [
    { hair: "#3d281c", shirt: "#ff6b6b", shirtDark: "#c94040" },
    { hair: "#263238", shirt: "#4ea8de", shirtDark: "#2a72a1" },
    { hair: "#7f4f24", shirt: "#2ec4b6", shirtDark: "#198c81" },
    { hair: "#4a2545", shirt: "#a66cff", shirtDark: "#703cc9" },
    { hair: "#b5651d", shirt: "#f4a261", shirtDark: "#c47133" },
    { hair: "#2b2d42", shirt: "#ff75a0", shirtDark: "#c74470" },
  ];

  // オフスクリーンCanvasキャッシュ
  const cache = {
    sushiWithPlate: {},
    sushiOnly: {},
    chefIdle: null,
    chefAction: null,
    customersNormal: [],
    customersHappy: [],
    heart: null,
    star: null,
  };

  function createPixelCanvas(pattern, customColors) {
    const h = pattern.length;
    const w = pattern[0].length;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");

    for (let y = 0; y < h; y++) {
      const row = pattern[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        const color = (customColors && customColors[ch]) || BASE_PALETTE[ch];
        if (!color) continue;
        g.fillStyle = color;
        g.fillRect(x, y, 1, 1);
      }
    }
    return c;
  }

  function initSprites() {
    // 寿司（お皿付き＆単体）を事前生成
    Object.keys(SUSHI_TYPES).forEach((id) => {
      const info = SUSHI_TYPES[id];
      const plateCanvas = createPixelCanvas(PLATE_PATTERN, {
        P: info.plateColor,
        Q: info.plateDark,
        L: info.plateLight,
      });
      const sushiCanvas = createPixelCanvas(SUSHI_PATTERNS[id]);

      // お皿＋寿司の合成スプライト（16x16）
      const combined = document.createElement("canvas");
      combined.width = 16;
      combined.height = 16;
      const cg = combined.getContext("2d");
      cg.imageSmoothingEnabled = false;
      cg.drawImage(plateCanvas, 0, 0);
      cg.drawImage(sushiCanvas, 0, -1);

      cache.sushiWithPlate[id] = combined;
      cache.sushiOnly[id] = sushiCanvas;
    });

    cache.chefIdle = createPixelCanvas(CHEF_IDLE);
    cache.chefAction = createPixelCanvas(CHEF_ACTION);

    CUSTOMER_THEMES.forEach((theme) => {
      const map = {
        M: theme.hair,
        C: theme.shirt,
        X: theme.shirtDark,
      };
      cache.customersNormal.push(createPixelCanvas(CUSTOMER_NORMAL, map));
      cache.customersHappy.push(createPixelCanvas(CUSTOMER_HAPPY, map));
    });

    cache.heart = createPixelCanvas(HEART_PATTERN);
    cache.star = createPixelCanvas(STAR_PATTERN);
  }

  /**
   * 寿司ドット絵を描画
   */
  function drawSushi(ctx, typeId, x, y, radius, options) {
    const opts = options || {};
    const showPlate = opts.showPlate !== false;
    const highlight = !!opts.highlight;
    const sprite = showPlate ? cache.sushiWithPlate[typeId] : cache.sushiOnly[typeId];
    if (!sprite) return;

    const size = Math.round(radius * 2.2);
    const half = Math.round(size / 2);

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 影（ドット風ピクセルシャドウ）
    if (showPlate) {
      ctx.fillStyle = "rgba(43, 29, 23, 0.22)";
      ctx.fillRect(Math.round(x - half * 0.72), Math.round(y + half * 0.52), Math.round(size * 0.72), Math.max(3, Math.round(size * 0.16)));
    }

    // 先頭ハイライト枠（ドット枠）
    if (highlight) {
      ctx.strokeStyle = "#fffdf7";
      ctx.lineWidth = 3;
      ctx.strokeRect(Math.round(x - half - 1), Math.round(y - half - 1), size + 2, size + 2);
    }

    ctx.drawImage(sprite, Math.round(x - half), Math.round(y - half), size, size);
    ctx.restore();
  }

  function drawChef(ctx, x, y, size, isAction) {
    const sprite = isAction ? cache.chefAction : cache.chefIdle;
    if (!sprite) return;
    const s = Math.round(size);
    const half = Math.round(s / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // 足元影
    ctx.fillStyle = "rgba(43, 29, 23, 0.18)";
    ctx.fillRect(Math.round(x - half * 0.65), Math.round(y + half * 0.75), Math.round(s * 0.65), 5);
    ctx.drawImage(sprite, Math.round(x - half), Math.round(y - half), s, s);
    ctx.restore();
  }

  function drawCustomer(ctx, themeIndex, x, y, size, isHappy) {
    const list = isHappy ? cache.customersHappy : cache.customersNormal;
    const sprite = list[themeIndex % list.length];
    if (!sprite) return;
    const s = Math.round(size);
    const half = Math.round(s / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, Math.round(x - half), Math.round(y - half), s, s);
    ctx.restore();
  }

  function drawEffectSprite(ctx, kind, x, y, size) {
    const sprite = kind === "heart" ? cache.heart : cache.star;
    if (!sprite) return;
    const s = Math.round(size);
    const half = Math.round(s / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, Math.round(x - half), Math.round(y - half), s, s);
    ctx.restore();
  }

  // 起動時にドット絵スプライトを生成
  initSprites();

  SushiGame.SUSHI_TYPES = SUSHI_TYPES;
  SushiGame.CUSTOMER_THEMES = CUSTOMER_THEMES;
  SushiGame.drawSushi = drawSushi;
  SushiGame.drawChef = drawChef;
  SushiGame.drawCustomer = drawCustomer;
  SushiGame.drawEffectSprite = drawEffectSprite;
})(window);

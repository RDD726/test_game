/**
 * 全5ステージの難易度＆設定データ
 * ステージが進むごとにネタの種類が増え、レーンが少し速くなり、目標人数も増えます。
 */
(function (global) {
  const SushiGame = (global.SushiGame = global.SushiGame || {});

  const STAGES = [
    {
      id: 1,
      name: "ステージ1：はじめての開店",
      subtitle: "4種のネタで基本をマスター！",
      goalCustomers: 10,
      laneSpeed: 0.055,
      sushiIds: ["maguro", "salmon", "tamago", "onigiri"],
      orderMin: 2,
      orderMax: 4,
      stockDepth: 14,
      items: { clearTrash: 2, shuffle: 2, magnet: 1 },
    },
    {
      id: 2,
      name: "ステージ2：ランチタイム",
      subtitle: "エビが新登場！連続タップを狙おう",
      goalCustomers: 15,
      laneSpeed: 0.062,
      sushiIds: ["maguro", "salmon", "ebi", "tamago", "onigiri"],
      orderMin: 2,
      orderMax: 5,
      stockDepth: 16,
      items: { clearTrash: 2, shuffle: 2, magnet: 1 },
    },
    {
      id: 3,
      name: "ステージ3：にぎわう夕方",
      subtitle: "かっぱ巻き追加！レーン管理がカギ",
      goalCustomers: 20,
      laneSpeed: 0.068,
      sushiIds: ["maguro", "salmon", "ebi", "tamago", "onigiri", "kappa"],
      orderMin: 3,
      orderMax: 5,
      stockDepth: 18,
      items: { clearTrash: 2, shuffle: 2, magnet: 2 },
    },
    {
      id: 4,
      name: "ステージ4：週末の満席",
      subtitle: "全7種解禁！イクラ軍艦がやってきた",
      goalCustomers: 26,
      laneSpeed: 0.074,
      sushiIds: ["maguro", "salmon", "ebi", "tamago", "onigiri", "kappa", "ikura"],
      orderMin: 3,
      orderMax: 6,
      stockDepth: 20,
      items: { clearTrash: 3, shuffle: 2, magnet: 2 },
    },
    {
      id: 5,
      name: "ステージ5：伝説の大繁盛",
      subtitle: "職人技で35人を笑顔にしよう！",
      goalCustomers: 35,
      laneSpeed: 0.082,
      sushiIds: ["maguro", "salmon", "ebi", "tamago", "onigiri", "kappa", "ikura"],
      orderMin: 3,
      orderMax: 7,
      stockDepth: 22,
      items: { clearTrash: 3, shuffle: 3, magnet: 2 },
    },
  ];

  SushiGame.STAGES = STAGES;
})(window);

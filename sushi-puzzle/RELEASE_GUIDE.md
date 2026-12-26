# iOS / Android アプリ化＆リリース完全手順書（初心者向け）

このガイドでは、いまパソコンで作った「回転寿司パズル」を **iPhone（iOS）や Android スマホの実機で遊べるアプリにして、ストア（App Store / Google Play）に公開するまでの手順** を、専門用語をできるだけ使わずに1ステップずつまとめています。

> このゲームはすでにスマホのノッチ（画面上部の切り欠き）やホームバー（画面下の線）を避ける **セーフエリア対応** が組み込み済みです。

---

## 全体の流れ（4ステップ）
1. パソコンに必要な無料ツールを入れる
2. ゲームをスマホアプリの形にまとめる（Capacitor を使う）
3. 自分のスマホに繋いでテストプレイする
4. App Store / Google Play へ申請して公開する

---

## ステップ1：パソコンに無料ツールを入れる

まずは以下の無料ソフトをインストールします（すべて公式サイトから無料でダウンロードできます）。

1. **Node.js（ノード・ジェイエス）**
   - アプリ化のコマンドを動かすための土台です。
   - 公式サイト（https://nodejs.org/ ）から **「LTS（推奨版）」** をダウンロードしてインストールします。
2. **Androidアプリを作る場合：Android Studio**
   - WindowsパソコンでもMacでもOKです。
   - 公式サイト（https://developer.android.com/studio ）から無料でインストールします。
3. **iPhone（iOS）アプリを作る場合：Xcode（エックスコード）**
   - ※ iPhoneアプリの書き出しと App Store 公開には **Mac** が必要です（MacのApp StoreからXcodeを無料で入れます）。
   - Windowsパソコンしかない場合は、まず **Android版** をリリースし、iOS版は後からMac（またはクラウドMacサービス）で書き出すのがおすすめです。

---

## ステップ2：ゲームをスマホアプリ化する（Capacitor）

ゲームのファイルをスマホアプリに変換するツール **Capacitor（キャパシター）** を導入します。

1. `d:\ゲーム制作\寿司` フォルダの中に **`www`** という新しいフォルダを作り、以下のファイル＆フォルダを **`www` の中へコピー** します。
   - `index.html`
   - `style.css`
   - `src` フォルダまるごと
2. `d:\ゲーム制作\寿司` フォルダで **コマンドプロンプト（またはPowerShell）** を開き、下のコマンドを1行ずつ実行します。

```bash
# 1. アプリ設定の初期化
npm init -y

# 2. Capacitor（アプリ化ツール）を入れる
npm install @capacitor/core @capacitor/cli

# 3. アプリ名とIDを設定（IDは世界に1つだけの名前。例: com.yourname.sushipuzzle）
npx cap init "回転寿司パズル" "com.yourname.sushipuzzle" --web-dir www
```

3. 作りたいスマホの種類を追加します。

```bash
# Androidアプリを追加する場合
npm install @capacitor/android
npx cap add android

# iPhone (iOS) アプリを追加する場合（Macのみ）
npm install @capacitor/ios
npx cap add ios
```

> **ゲームを修正したあとの反映方法**
> `www` フォルダの中身を更新したあと、`npx cap sync` を実行するだけで、Android / iOS 両方のアプリに最新版のゲームが反映されます。

---

## ステップ3：自分のスマホで実機テストする

### Android スマホでテストする場合
1. スマホの「設定」→「デバイス情報」→「ビルド番号」を7回タップして開発者モードをONにし、「USBデバッグ」をONにします。
2. パソコンとスマホをUSBケーブルでつなぎます。
3. 下のコマンドで Android Studio を開きます。
   ```bash
   npx cap open android
   ```
4. Android Studio の画面上部にある緑色の **▶（再生ボタン）** を押すと、自分のスマホに「回転寿司パズル」がインストールされて起動します！

### iPhone（iOS）でテストする場合（Mac）
1. MacとiPhoneをケーブルでつなぎます。
2. 下のコマンドで Xcode を開きます。
   ```bash
   npx cap open ios
   ```
3. Xcode の上部で自分のiPhoneを選び、**▶（再生ボタン）** を押すと実機で遊べます。

---

## ステップ4：アプリストアに公開する

### Google Play（Android）に公開する
1. **Google Play Console** で開発者アカウントを登録します（初回のみ登録料 25ドル）。
2. Android Studio のメニューから **Build → Generate Signed App Bundle / APK** を選び、提出用ファイル（`.aab`）を書き出します。
3. Google Play Console にアプリ名・説明文・スクリーンショット・アプリアイコンを登録し、`.aab` ファイルをアップロードして審査に出します。

### App Store（iPhone）に公開する
1. **Apple Developer Program** に登録します（年会費 約12,980円）。
2. Xcode のメニューから **Product → Archive** を選び、App Store Connect へアップロードします。
3. **App Store Connect** で説明文やスクリーンショットを登録し、審査に提出します。

---

## 将来イラスト画像を差し替えたくなったら？
- 現在のドット絵はすべて `src/pixelArt.js` にまとまっています。
- もし後から自分で描いたドット絵画像（PNGなど）を使いたくなった場合は、`www/assets/` フォルダに画像を入れて、`src/pixelArt.js` の読み込み部分を差し替えるだけでゲーム全体が一気に切り替わります！

# しおさい水族館　展示と動線の改善案

2026年12月28日　｜　対象 [be4d524](https://github.com/hata-daichi-11/shiosai-aquarium/commit/be4d52450b7f992d9fe461d4cc2dc19c509b88a0)　｜　[試作用パッチ](shiosai-study.patch)　｜　[導入前の確認](#試し方)

一人称で近づいたときの見た目と、歩いても飛んでも操作しやすい館内を優先した。**このブランチは資料とコード例の追加だけ。** ゲーム本体、配信設定、既存のセーブは変更していない。以下の画面は一時コピーで動かした試作。AI生成画像や参考写真の貼り込みは使用していない。

|ミズクラゲ|タコクラゲ|アカクラゲ|カラージェリー|
|---|---|---|---|
|![傘の透過](screens/j0.jpg)|![白い斑点](screens/j2.jpg)|![長い触手](screens/j5.jpg)|![青い傘](screens/j6.jpg)|

![シロナガスクジラの目と上顎](screens/w1.jpg)

## 内容と進捗

|読みたいこと|資料|検証範囲|
|---|---|---|
|クラゲ7タイプ、クジラ5視点、マンボウ、ラッコ、セイウチ、着水、光の壁、川と植物、CC0素材、待機画面|[生き物・映像と出典](exhibits.md)|実際の3D表示とコード。素材ファイルは別添|
|シャチの壁、クジラの貫通、スマホの上昇と着地、観客席への移動、2階の通路|[再現手順・比較・残る課題](fixes.md)|修正前後を検査。スマホは Chromium のタッチエミュレーション|
|2階と地下、カフェ、水槽6形状、建築の参考例、配管・ろ過|[図面と出典](facility.md)|2階通路とろ過機などは差分に収録。地下窓、新形状エディター、並列配管は独立案|
|新しい展示を動かして見る|[プレビュー](preview.html)・[形状](shapes.mjs)・[地下窓と配管](extension.mjs)|パッチ適用後に下記の手順でローカル表示。GitHubのファイル画面はソース閲覧用|

**比較の要点**　T27 は体長を保ったまま、側面を越えた個体時点が1,278 / 5,400から0 / 5,400。P07 は北壁と段・背の交差が41・31三角形からどちらも0。スマホで右余白59 pxのとき39 px重なった2ボタンは12 px離れた。自動接続で正常になった水槽は35から37へ増加し、T22・T27 は引き続き能力不足。

![スマホの上昇・着地を分離した操作画面](screens/phone-pad.png)

## 試し方

対象リポジトリのクローンで、未使用の一時作業場所を用意する。以下で変更が入るのは新しい作業場所の中だけ。Node.js 22以降を想定し、検証は24で行った。以前の Issue #9 のパッチは重ねない。

```sh
git fetch origin docs/aquarium-study-20261228
git worktree add --detach ../shiosai-check FETCH_HEAD
cd ../shiosai-check
node --experimental-default-type=module docs/aquarium-study/measure.mjs
git apply --check docs/aquarium-study/shiosai-study.patch
git apply docs/aquarium-study/shiosai-study.patch
git diff --check
node --experimental-default-type=module docs/aquarium-study/measure.mjs
node --experimental-default-type=module docs/aquarium-study/verify.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

[展示試作室](http://127.0.0.1:8000/docs/aquarium-study/preview.html)はクラゲから開始。下のボタンで種類を選び、横にドラッグする。上の「クジラ」では全身、顔と目、背中、見上げる、尾びれを切り替える。ショーの飛沫は「着水」、光だけの部屋は「光の潮汐」。[同じ作業場所のゲーム本体](http://127.0.0.1:8000/)は新規のブラウザープロファイルで開く。俯瞰と一人称の両方で確認する。

[measure.mjs](measure.mjs) の `hits` が側面、`counts` の3番目が底。水面は4番目。`verify.mjs` は別の初期配置でも検査するため、寸法や呼吸の回数は測定用と異なる。終了時に `PASS` が2行出ることを確認。テスト用の画像・Canvas代替処理は検査プロセス内だけで使用している。

[スマホ操作の確認](mobile.py)は任意。Python の Playwright と Chromium が使える環境で、適用後の作業場所のルートから `python3 docs/aquarium-study/mobile.py` を実行する。ブラウザのパスを指定する場合は `CHROMIUM` 環境変数を使う。安全領域の CSS 置換と入力観測はテスト用ブラウザ内に限る。

## Claude Code への引き継ぎ文

> しおさい水族館の追加提案は GitHub の `docs/aquarium-study-20261228` ブランチ内、`docs/aquarium-study/README.md` にあります。基準は `be4d524` です。最初に `fixes.md` を読み、`shiosai-study.patch` と現在の差分を照合してください。既存のコード・セーブ・公開設定を変更せず、一時 worktree でのみ適用と検証を行ってください。main に進展があれば手元の変更を維持し、競合する箇所は機能ごとに比較してください。
>
> 最初にスマホ操作と P07、T27 の貫通、次にクラゲの傘・口腕・櫛板、クジラの泳ぎと噴気、マンボウ・ラッコ・セイウチ、着水の描画を確認してください。既存の5タイプ、4展示室、ドリンク3店、屋外設備2か所、魚類展示を保持してください。館内の幻想照明だけを光の展示に切り替えます。AI生成画像、外部の秘密情報、旧パッチを混ぜないでください。
>
> 続いて `facility.md` と図面を参照し、T22 回廊と自動管径を検証してください。B1、非矩形の編集機能、複数経路の割り当ては独立した検討用コードです。既存機能と統合済みと扱わず、必要な接続箇所を報告してください。実機未確認の項目、数値結果、再現手順、スクリーンショットをまとめてください。マージと公開は保留してください。

![共有された4つの参考場面に合わせた設計図](T02-references.svg)

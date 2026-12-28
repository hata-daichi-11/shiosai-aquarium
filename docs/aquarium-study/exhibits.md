# ガラスの前で見分けられる生き物

[一覧](README.md)　／　[コード差分](shiosai-study.patch)　／　[プレビューのソース](preview.html)　／　[測定と再現](fixes.md)

写真は掲載していない。ここにある生き物の画像は、パッチのモデルとシェーダーをブラウザで動かしたときの画面。接写では水槽の色と濁りを抑えて形を確認している。種名はゲーム内の展示名。「シーネットル」「クシクラゲ」などはグループ名も含む。

## クラゲを止めて、動かして、見比べる

|ミズクラゲ|シーネットル|タコクラゲ|オワンクラゲ|
|---|---|---|---|
|![ミズクラゲ](screens/j0.jpg)|![シーネットル](screens/j1.jpg)|![タコクラゲ](screens/j2.jpg)|![オワンクラゲ](screens/j3.jpg)|
|傘の上から四つの馬蹄形を透かす|琥珀色の縞と長い口腕|白い斑点と太い房|細い放射管と緑がかった縁|

|クシクラゲ|アカクラゲ|カラージェリー|
|---|---|---|
|![クシクラゲ](screens/j4.jpg)|![アカクラゲ](screens/j5.jpg)|![カラージェリー](screens/j6.jpg)|
|卵形の体の八列に光が走る|赤い放射状の帯と、遅れて流れる触手|青く厚い傘と短い房|

基準版 [features.js](https://github.com/hata-daichi-11/shiosai-aquarium/blob/be4d52450b7f992d9fe461d4cc2dc19c509b88a0/fish/features.js#L77) の先頭5タイプを保持して2タイプを追加。円柱室では水槽ごとに切り替え、`jellyArc` の4枚窓では左からミズ、タコ、アカ、カラーを分けて展示する。光廊では同じシェーダーで頂点を窓まで移動するので、原点にある変形前のメッシュを基準に表示を切らない。

- **傘の厚み**　視線と表面の角度から反射と透明度を変える。中央は周囲が透け、縁と細い管を通ると輪郭が残る。白飛びしやすい加算合成は細い線に絞る。色を抜いても輪郭で判別できるか確認する。
- **拍動**　周期の最初の29%で傘を絞り、残りでゆっくり開く。縁の変形を中心から遅らせ、傘・触手・口腕で同じ中心と傾きを参照する。細い触手の先端は根元より遅れ、口腕のひだは幅のある両面メッシュで表現。タコとカラーは傘の縁から長い糸を出さない。
- **櫛板**　クシクラゲの表示は独立した卵形。反射が縦に移る様子を8列の短い光で近似。拍動を加えない。虹色は照明の見え方を強調した演出。
- **負荷**　通常版は傘・線・ひだ・クシクラゲをインスタンス描画。軽量版では口腕の面を省き、線を残す。接写だけ傘を104×44分割、ひだを54分割にする。群れの半透明の前後関係、ガラス越しの画質、実機のフレーム時間は追加確認が必要。個体間の物理衝突は扱わない。

### 観察の根拠

[すみだ水族館のクラゲ解説](https://www.sumida-aquarium.com/column/652/)と[アカクラゲ](https://sumida-aquarium.com/about/animals/akakurage/)、[加茂水族館のタコクラゲ](https://kamo-kurage.jp/shonaikurage/takokurage/)、[新江ノ島水族館の櫛板の解説](https://www.enosui.com/diaryentry.php?eid=02089)、[Monterey Bay Aquarium の Sea nettle](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/sea-nettle) を形と動きの参照先とした。拍動の数値・色・組み合わせはゲーム用の演出値。実測の飼育条件や厳密な種同定には用いない。

## シロナガスクジラ　遠くでは大きさ、近くでは皮膚と眼

![横から見た試作](screens/w0.jpg)

![頭部と眼](screens/w1.jpg)

![下からのどの溝と胸びれを見る](screens/w3.jpg)

[元の体と動き](https://github.com/hata-daichi-11/shiosai-aquarium/blob/be4d52450b7f992d9fe461d4cc2dc19c509b88a0/fish/mammals.js#L215) に対する変更。幅のある丸い上顎、中央の隆起、口の境目、喉の溝を断面から作る。眼を小さくして口の後方に合わせ、胸びれと尾びれには厚みを持たせ、先端を薄く絞る。背中は左右で異なる青灰色の斑紋。輪郭にテクスチャの継ぎ目が出ないようにする。通常版の体表は 2048 × 1024、軽量版は 1024 × 512。尾は上下に打ち、浮上中は振幅を弱める。

基準版は `L=36` に個体差を乗せる巨大演出。試作はこのスケールを残し、外に出ないかを同じ条件で比較した。[NOAA の解説](https://www.fisheries.noaa.gov/species/blue-whale) と [Naturalis の形態記載](https://marine-mammals.linnaeus.naturalis.nl/linnaeus_ng/app/views/species/taxon.php?epi=59&id=58557) を参考に、教育展示では別のモデル設定として全長25〜29 m程度を提案する。T27 は架空の展示。実際にこの大きさの施設で飼育できるという説明にはしない。

### 大きさを体感する観覧順

1. 南側の床から目線 1.62 m。幅の狭い縦窓の手前に立ち、人の目と同じ高さに手すりの支柱や案内板を残す。先に影が通り、次に小さな眼、最後に尾だけが見える。
2. 正面の広い窓まで歩くと前後の個体が別々の深さにいる。あおり視点でも画角やカメラを強制的に切り替えない。顔が横切る前に光が弱まり、通過後に薄い揺らぎが戻る演出を追加候補にする。
3. T27 の頭上窓は南端の床を下げて水域の外から見上げる案を優先。今のクジラ経路は内部のトンネルを避けない。水域内に管を通すときは、管と泳ぐ体の各断面との距離を判定してから配置を確定する。既存の通り抜けは T22 にある。
4. 水面を割るショーは P07 の円形席、P11 のイルカ、地下窓案から見る。クジラは呼吸時の浮上と噴気を残す。着水の瞬間は水膜、滴、霧、泡、余波の順で時間差を見せる。画面の振動を付ける場合は強さ 0 を選べるようにする。

## 着水・ほかの動物

[Contact](https://github.com/hata-daichi-11/shiosai-aquarium/blob/be4d52450b7f992d9fe461d4cc2dc19c509b88a0/fish/mammals.js#L808) と [Splash](https://github.com/hata-daichi-11/shiosai-aquarium/blob/be4d52450b7f992d9fe461d4cc2dc19c509b88a0/fish/mammals.js#L921) には既に頭・胴・尾の水面通過を補間する処理がある。これを残し、入水の飛沫を細くして初速に角度差を付け、水膜と楕円の泡の輪を壁までの距離に合わせた。標準の粒子枠は520から820へ、軽量は260を維持。接水ごとに噴射位置を求め、呼吸の霧からは泡の輪を発生させない。プレビューは速度の異なる2回の胴体接水を交互に再生する。

回帰テストはシャチ、イルカ、ペンギンを毎秒15・30・60フレームで着水させ、同じ部位の発火の重複、粒子の消滅、水中の泡、壁の外の粒子を確認。水膜が広がって裂ける参考に [Splash Lab の水面突入研究](https://splashlab.org/2016/05/31/crown-sealing-and-buckling-instability-during-water-entry-of-spheres-publication-in-journal-of-fluid-mechanics/) を使用。球の実験で、動物の水しぶき量を決めるデータには使っていない。流体計算は省略した。

|展示|症状と造形上の対処|照合先|
|---|---|---|
|マンボウ|正規化した全長が1.09、テクスチャの横座標が1を超えた頂点が184。全長を1に揃え、閉じた頭部と控えめな口を成形。胴の曲がりを抑えて背びれ・しりびれを動かす。範囲外は0頂点。|[Monterey Bay Aquarium](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/ocean-sunfish)|
|ラッコ|眼、丸い口元と鼻、前足を調整。顔と胴の色の境界を段階的にする。一本ずつの毛は未実装。|[Sea otter](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/sea-otter)|
|セイウチ|口先に厚みを出し、先へ向けて細くなる湾曲した牙、左右の口ひげと鼻の位置を調整。|[Alaska SeaLife Center](https://alaskasealife.org/alaska_species/1)|

## 水が流れて見える場所と、止まって見える場所

[アクア・トト ぎふの上流](https://aquatotto.com/freshwater/4f/)と[中下流](https://aquatotto.com/freshwater/3f/)のように、同じ川でも流れの速さ・石の粒・岸の植生が変わる。`fish/water.js` の試作は淡水テーマで長辺方向を流れの軸にし、浮遊物の速度と水草の傾きを揃える。次の段階で [river 関数](extension.mjs) を接続し、水の流れる方向を魚の定位・岩陰・流木にも共有する。

|区画|視線が拾う流れ|配置するもの|
|---|---|---|
|上流の瀬|中央は速く、岩の後ろに小さなよどみ|露出した丸石、岸の草、ヤマメの体を上流向きに。浮葉を全面には敷かない|
|中流・淵|岸際で流速を落とし、細かい粒子がゆっくり回る|流木、礫、岸際のツルヨシを水面境界に集める|
|池・ワンド|流れが弱く、浮葉の隙間だけ水面反射が見える|ヒシを部分的に。河川全体への一律配置は避ける|
|海獣プールと外洋|呼吸・旋回・着水をきっかけに局所的な波を見せる|淡水の植生や一定の川の流れを適用しない|

### CC0 素材の扱い

別添 `Shiosai_CC0_Models.zip` に下表の静的なGLBと出典を収録。ゲーム本体への自動読み込みなし。大きいデータは展示室に近づいたら読み込み、低解像度版を先に出す。根や葉の高さ、モデルの向き、縮尺を調整する。特に魚は遊泳のための頂点の重み付けが必要。

|素材と配布元|概算サイズ|採用候補|
|---|---:|---|
|[Japanese reed](https://sketchfab.com/3d-models/cc0-japanese-reed-phragmites-japonicus-365c33ce6b5a4a68898b97c69cfe0b2f)|17.1 MB|淡水の岸|
|[Water chestnut](https://sketchfab.com/3d-models/cc0-water-chestnut-trapa-japonica-d8f69be743ba4a4aa3546ca6ca2046c4)|46.5 MB|緩流の浮葉|
|[Yamame](https://sketchfab.com/3d-models/cc0-yamame-masu-salmon-9a2afe1e698741f496d1f8bc3fd6dc4f)|25.9 MB|渓流の形状参照|
|[Industrial Pipes 01](https://polyhaven.com/a/modular_industrial_pipes_01)|4.8 MB|屋上と屋外ヤード|
|[Pipes Plastic 01](https://polyhaven.com/a/modular_pipes_plastic_01)|3.1 MB|バルブ周りと分岐|

前3点は Sketchfab の ffish.asia / floraZia.com、後2点は [Poly Haven](https://polyhaven.com/license) の素材。今回調べた範囲で動物の見た目・形式・CC0の条件をすべて満たすクラゲ、クジラ、ラッコ、セイウチ、マンボウの代替モデルは選定できず、造形と動きはコードで作成した。

## 壁面展示と待機画面

館内の `fantasy` 照明（例 X=26、Z=0）の映像を、世界座標でつながる「光の潮汐」に変更。海中カメラの撮影を外し、扉と出口はふさがない。外の海、実際の魚類展示、P07 のショー用スクリーンを残す。プレビューの「光の潮汐」で三方向の壁のつながりを確認する。

![待機画面3案](U01-start.svg)

A案をパッチに収録。CSS の光と文字で起動し、既存の読込完了を受けて閉じる。B案では47,827マスの平面形状から館の輪郭を描く。C案では描画準備が済んだ水槽を無人のカメラで映す。進捗率の見せかけや時間稼ぎは入れない。AI生成画像を使わない。

# えがきロジック

ノノグラム（お絵かきロジック）。行・列の数字から塗るマスを決め、全部正しく塗ると動物・食べ物・道具のドット絵が現れて色づく。ステージ選択は図鑑。

- 公開: https://masato-masa.github.io/egaki-logic/
- 規則: 標準のノノグラムのみ。タップで塗る⇄消す、なぞると一括（最初に動いた向きに固定）、長押しか右下のボタンで ×。
- 面: 9 ワールド = 43 面（5×5 〜 13×13。8 ワールド × 5 面 + 13×13 を 3 面）。絵は `scripts/art.ts`（コード製のドット絵データ）→ `npm run levels`（論理可解になるよう、さらに難度の目標に寄せるため、縁の 1〜3 マスだけ整える。`fixed` の絵は崩れやすいので触らない）→ `src/levels.json`。
- 難度: `scripts/difficulty.ts`。depth（全部の線をいっせいに解く巡の数）と手筋の種類。ワールド内は depth の小さい順。
- 検証: `npm test`（論理だけで解ける・解が 1 つ（方式 A/B の二重確認）・ヒントで完走・ワールドごとの難度表）。
- 一覧画像: `node --experimental-strip-types scripts/gallery.ts 出力.png`（全面を並べて見比べる）。
- 保存: localStorage `egakilogic:v2`（v1 のクリア済みは絵の名前で引き継ぐ）。
- `npm run dev` / `npm run build` / `npm run deploy`

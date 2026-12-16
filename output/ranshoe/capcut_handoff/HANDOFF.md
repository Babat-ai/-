# ランシュー何履いてますか？ — CapCut引き継ぎ

クラウドで作った完成版（`../ranshoe_IMG1051_edit.mp4`）と同じ編集を、
**PCのCapCutの中で再現する**ためのデータです。

## 使い方（PCのClaude Codeに渡す）

1. このリポジトリをPCに用意する（GitHubの `claude/eloquent-faraday-j934x6` ブランチ）
2. 素材をPCの1つのフォルダに置く：IMG_1051 / IMG_1052（iPhoneの元動画）
3. Claudeデスクトップアプリで、そのフォルダを開いてClaude Code（ローカル）を始める
4. 次の文をそのまま送る：

```
output/ranshoe/capcut_handoff/edit_plan.json と HANDOFF.md を読んで、
同じ編集をPCのCapCutの中で再現してください。
素材は <素材フォルダのパス> にあります（IMG_1051, IMG_1052, logo_outline.png）。
私はプログラミング初心者なので、何をしているか説明しながらステップごとに進めてください。
```

## edit_plan.json の中身
- `clips`：74クリップ。完成タイムライン上の位置・素材の使用位置・ズーム（倍率と中心）・音量
- `telops`：テロップ全文と表示時間（インタビュアー白／インタビュイーはラベンダー、15文字以内）
- `logo`：ロゴを出す時間（冒頭と、2回目の「ランシューは何履いてますか？」）
- `shoe_label`：シューズ名の札（ADIDAS × SATISFY / Adios Pro 4）
- `logo_outline.png`：白フチ付きロゴ（透過PNG）

# 少人数テスト準備：検証記録

最新の結果は[12月13日の確認結果](#pilot-mail-dec13-results)と [ガイド第8-22節](PILOT_GUIDE.md#pilot-mail-dec13) を参照。[10タスクの対応表](#pilot-ten-task-results)と[本番の本人確認記録](#pilot-owner-confirmation-results)も参照できる。

実施日：2026-12-03（日本時間）。対象は今回のローカル変更。既存の本番アプリの検証結果を、新機能の本番成功とは扱わない。

## 自動テスト

| 項目 | 結果・範囲 |
| --- | --- |
| `node --test tests/habit-utils.test.mjs tests/api.test.mjs` | 19件成功。日付・頻度・ストリーク、JWTでの所有者決定、記録重複防止、メモ保持、設定入力検証、全件エクスポート・秘密情報の除外、リセットの本人限定処理など。API通信はモック |
| `node node_modules/typescript/bin/tsc --build` | 成功。フロントとAPIの両方を含む |
| `node node_modules/vite/bin/vite.js build` | 成功。圧縮前のJSチャンクが500kBを超えるサイズ警告あり。ビルドエラーではない |
| Playwright＋既存Edge、フィードバックURL未設定 | 模擬Auth/DBのブラウザテスト成功。実メール・実JWTによるDB操作ではない |
| Playwright＋既存Edge、テスト用HTTPSフォームURL設定 | 同テスト成功。リンク表示・URL・別タブ・noreferrerを確認。実フォームへの送信は行わない |
| 画面幅 | 320/360/375/390/430/768/1280pxで該当画面の横はみ出しなし。既存の完了ボタン44px以上、設定画面のスクリーンショットも目視確認 |

追加依存関係はインストールしていない。最初のブラウザ起動はWindowsの制限により終了し、サーバーの接続環境を揃えて既存Edgeで再実行した。最終結果はその再実行に基づく。

ブラウザテストは、新規登録表示、ログイン、習慣作成/編集/削除、達成/取り消し、メモ、更新/再ログイン保持、アカウント切替、日付切替に加え、次を確認する。

- 表示名・目標の入力中はPATCHなし。保存時1回。失敗時は入力が残り、再保存可能。
- 自動振り返りのON/OFF、データ説明のダイアログとEsc。
- JSON持ち出し、取り消し済み記録/メモ、ダウンロード失敗後の再試行。
- リセットのキャンセル、許可後は本人のデータだけが消え、他アカウントは残る。
- 再設定メールの受付表示、SMTP宛先制限の日本語エラー、確認用パスワード不一致。
- 再設定リンクで通常の習慣APIを読み込まないこと、再設定画面のページ更新、パスワード更新後のログアウトとURL掃除、期限切れリンク。
- 意図的な503/400以外にConsole/Pageエラーなし。テストで意図的に出したエラーは実サービス障害ではない。

## 実Supabaseの読み取り確認

- 目的のプロジェクトと一致し、`ACTIVE_HEALTHY`。
- 公開Auth設定はHTTP 200。Email有効・メール確認必須。
- public.users / public.habits / public.habit_records が存在し、3テーブルともRLS有効。
- 曜日・週/月目標・メモ等の既存カラムと、`habit_records(habit_id,user_id)` → `habits(id,user_id)` の複合FKが存在。
- Supabaseの診断はsecurity/performance/healthのチェック完了。次の既存指摘を確認した。設定・索引・ポリシーは変更していない。
  - [漏えいパスワード保護が無効](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)：配布前に利用可能な設定と運用を確認する。プラン変更やサービス追加を自動で行わない。
  - [RLSのauth.uid()評価に関する性能警告](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan)：11ポリシー。ユーザー分離が破れているという指摘ではない。最適化するならverifyの期待定義も含めて別途非破壊レビューが必要。
  - [複合FKのカバー索引不足](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)：1件、性能上の情報。FKそのものが存在しないという意味ではない。少人数テストのために勝手に索引を追加しない。

今回SQL・Migrationは実行せず、実アカウントの習慣・メモを読み出したり変更したりしていない。カタログ/構成情報の確認だけで、本人JWTによる実RLSの成功とは断定しない。

## 未確認・配布前の作業

- SMTPの設定、外部の友達・家族への確認/再設定メール受信、リダイレクト許可、実リンクによるパスワード更新。
- 既存DBへのschema再適用は不要。今回verify.sqlは自動実行していない。管理者が読み取りで実行し、CASCADE・ポリシー・Authトリガー・プロフィールの状態を再確認する。
- 新機能を含む本人JWTによるA/Bの実API・直接RESTのRLS試験。新機能の実データ持ち出し・テスト用アカウントのリセット・管理者によるアカウント削除の運用試験。
- iPhone/Android実機での再設定メールからの復帰・ダウンロード・任意通知。
- `VITE_FEEDBACK_URL`の実フォーム設定、問い合わせ担当、フォームの保存期間と説明。未設定ならフォームボタンは出ず、招待者への直接連絡を案内する。
- 今回の変更のレビュー・commit/push・本番反映。現在の本番サイトは今回の新機能をまだ配信していない。

APIのエクスポートはページングし、大量すぎる場合はエラーにして部分ファイルを返さない。通常画面の既存データ取得上限や長期・大量利用は別途検証が必要。JSONは編集中のスナップショットをトランザクション固定しないため、ダウンロード中は別端末で編集しない。

アカウント削除は現在依頼制。自動削除用の管理権限は追加していない。詳しい手順は [PILOT_GUIDE.md](PILOT_GUIDE.md)。本格的なPush通知・操作イベントの自動収集・生成AI・第三者解析は未実装で、今回の配布準備に追加すべき対象ではない。

Supabase連携後の専用スキルによる追加レビューでは、認可がユーザー編集可能なmetadataではなく検証済みuser.idに基づくこと、UPDATEの所有者条件とWITH CHECK、非公開のAuthトリガーと空search_pathをコード・既存SQLで確認した。実DBでのSQL再実行やポリシー変更はしていない。削除前の全端末セッション終了、発行済みJWTの残存、直接RESTでの削除後確認を運用手順に補足した。SMTP設定・Redirect許可一覧を取得する機能は現在の連携ツールにないため、管理画面での確認と実メールの受信試験は引き続き未確認。

## 変更ファイル一覧

- `src/App.tsx`
- `src/api.ts`
- `src/supabase.ts`
- `src/authMessages.ts`（追加）
- `src/pilot.ts`（追加）
- `src/vite-env.d.ts`
- `src/styles.css`
- `src/components/AuthView.tsx`（追加：既存ログインUIを移動し再設定を追加）
- `src/components/PasswordRecoveryView.tsx`（追加）
- `src/components/SettingsView.tsx`（追加：既存設定UIを移動し配布向け機能を追加）
- `src/components/DataInfoDialog.tsx`（追加）
- `src/components/HabitForm.tsx`
- `api/export.ts`（追加）
- `api/profile.ts`
- `api/data.ts`
- `vite.config.ts`
- `tests/api.test.mjs`
- `tests/browser-smoke.mjs`
- `.env.example`
- `AUTH_SETUP.md`
- `HABIT_FEATURES.md`
- `PILOT_GUIDE.md`（追加）
- `PILOT_TEST_RESULTS.md`（追加：本ファイル）

`supabase/*.sql`、`.env.local`、依存関係とロックファイルは変更していない。

## 2026-12-04：一括確認での追記（Asia/Tokyo）

既存の記録は保持し、独立項目を並行確認した。24件の正式な状態と一括の手動操作手順は [PILOT_GUIDE.md 第8-10節](PILOT_GUIDE.md#pilot-batch-results) を参照。**成功2・失敗0・保留22。今回の未公開改修版の配布判定は「配布不可」**。自動試験の成功を実ユーザー・実メール・実機の合格としていない。

### A. ローカル品質確認

| 確認 | 結果 |
| --- | --- |
| 指定のNode自動テスト | 19件成功、失敗/skip/todoは0。日付・頻度・ストリークと模擬APIの所有者判定・記録・設定・JSON等 |
| TypeScript | `node node_modules/typescript/bin/tsc --build` 成功 |
| 本番ビルド | `node node_modules/vite/bin/vite.js build` 成功。JS 511.27kB / gzip 144.55kBでサイズ警告のみ |
| lint | package.jsonに設定なし。未実施 |
| APIルート | ダミー接続設定のViteでdata/habits/records/profile/export/habits/:idの未認証GETがすべて401 JSON。書き込み・本人データ取得はしていない |
| 秘密情報検査 | ソース・文書・テストと生成distを合わせて52ファイルを検査した時点で、Secret Keyリテラル・service_role JWTなし。ローカル公開キーのソース直書きなし。実値は出力していない |
| 環境変数・Git | .env.localはVITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYのみ、対象プロジェクト・Publishable形式と一致。Git管理外、gitignore適用。実.envファイルの追跡なし |
| ログ・TODO | 作業フォルダーの.logは0件。APIの接続エラーログは既知の接続コード等だけで認証ヘッダー/キーを含めない。実運用ログは未監査。src/api/testsにTODO/FIXME/HACK/XXXなし |

### B. Supabase・認証・公開APIの読み取り

- HealthyとRLS有効の既知の成功は繰り返していない。新たにカタログSELECTで11ポリシーの所有者条件・対象ロール・権限を確認した。usersはid、habits/recordsはuser_idをauth.uid()と照合し、UPDATEにはUSINGとWITH CHECKがある。
- anonには3テーブルの4操作権限なし。authenticatedにはusersのSELECT/INSERT/UPDATE、habits/recordsのCRUDのみ。各行の所有条件はRLSで制限される。プロフィールDELETEは許可しない。
- 公開Auth設定のGETは200、Email有効・メール確認必須。SMTP秘密設定・テンプレート・Site URL/Redirect許可一覧は現在の連携では取得できず、管理画面のユーザー確認待ち。
- Publishable Keyのみの匿名REST（select=id&limit=0）は3テーブルとも401 / 42501。実データ行は取得していない。実ユーザーBが本人の行を取得でき、Aの行を取得できないことの証明にはならない。
- 現行本番のページは200、未認証/api/dataは401 JSONで個人データなし。これによりENV-03を成功へ変更した。新しいエクスポートAPIの公開確認は新版未公開で保留。ENV-02の本番変数の実効値/保存時系列は別途確認が必要。
- APIは検証した本人ID・本人JWT・公開キーを使い、Secret/Service Roleを必要としない。DB設定変更・DDL・schema/verify実行・実データ読み出し/書き込みはしていない。

### C. 実ユーザーA/Bの手順

ガイド第8-10節に一括で記載した。許可後にA登録/確認/保存→B登録/確認/本人取得→画面/API/JSON/直接RESTの分離→Aへ戻って保持→追加許可後のみA-TESTのIDへの編集/達成要求の拒否、の順。パスワード/JWTの提供を求めない。今回は実行せず、元の24チェック外の書き込み拒否も未確認として区別している。

### D. 4画面幅のブラウザ試験

既存のPlaywrightとEdgeを使い、独立したプロファイル・ダミー接続設定・模擬Auth/DBで実行した。新規インストールなし。320/375/390/430pxそれぞれでログイン、習慣作成/頻度/編集/削除、完了/取り消し、メモ、設定、更新/再ログイン、JSON、説明ダイアログ、模擬再設定を操作した。ログイン・習慣フォームを含む対象画面で横はみ出しなし。意図的な400/503はエラー表示/再試行の試験で、予期しないConsole/Pageエラーはない。

`TEST_VIEWPORT_WIDTH` を既存ブラウザ試験へ追加し、操作途中も対象幅へ戻るようにした。横幅だけでなく次の実寸も記録する。数値はCSS px（幅×高さ、文字サイズ）。

| 操作幅 | ログイン入力 | ログインボタン | 習慣名入力 | 完了ボタン | 編集/削除 | 設定入力の最小値 |
| --- | --- | --- | --- | --- | --- | --- |
| 320 | 248×50・16px | 248×46・12px | 264×58・16px | 66×44・12px | 26×40・8px | 68×46・16px |
| 375 | 303×50・16px | 303×46・12px | 315×58・16px | 72×44・12px | 32×40・9px | 68×46・16px |
| 390 | 318×50・16px | 318×46・12px | 330×58・16px | 72×44・12px | 32×40・9px | 68×46・16px |
| 430 | 358×50・16px | 358×46・12px | 370×58・16px | 72×44・12px | 32×40・9px | 68×46・16px |

**注意：編集/削除の文字・幅は小さい。** 完了ボタンの44px検査を「全ボタンが押しやすい」証拠にはしない。原因候補は既存src/styles.cssのhabit-card__manage-buttonのスマホ用指定。次はMOB-01で実機の押しやすさと判読性を確認する。今回、CSSやアプリ機能は変更していない。iPhone/Androidの実機、メールリンク復帰、実ダウンロード先、指での操作はすべて保留。

### E. フィードバック導線

- 実ローカルVITE_FEEDBACK_URLは未設定。値を追加していない。
- 未設定の模擬環境は4操作幅でボタン非表示、空リンクなし。不正URLの除外は単体テストで成功。
- 別のダミーHTTPS設定で390pxの模擬ブラウザ試験も成功。設定画面のリンク先・target=_blank・rel=noopener noreferrerを確認。実フォームへ移動/送信はしていない。
- 実フォーム・担当者/閲覧者/保持期間・Vercelの設定有無・実受信はユーザー確認/設定待ち。

### 保持した制限と残課題

今回の変更ファイルはPILOT_GUIDE.md、PILOT_TEST_RESULTS.md、tests/browser-smoke.mjsのみ。既存のアプリ/API改修は保持した。Supabase設定・DB/スキーマ・実データ・.env・パッケージ/ロックファイルは変更していない。メール・フォーム送信、実アカウント作成、commit/push、デプロイなし。試験用のローカルサーバーだけを停止し、既存の利用者用サーバーは停止しない。

管理画面での変数/SMTP/Redirect/フォーム確認を一括依頼済み。実受信・本人A/Bの分離・スマホ実機・新機能の検証対象版は引き続き必要。既知のSupabase診断指摘とJSサイズ警告は上の過去記録どおり維持し、今回解消済みとは報告しない。

試験サーバー終了時の出力には、模擬recoveryリンクの固定した将来の有効期限と固定テスト時計の差によるSDKの時刻警告もあった。実端末の時刻異常や本番Auth障害を確認したものではない。Console/Pageのエラーなしという結果は、警告も一切ないという意味ではない。試験サーバー2つは割り込みで終了しており、その終了コードを自動テスト失敗へ数えていない。

## 2026-12-04：公開前整理・管理画面の閲覧確認

最新の結果・24件の個別状態は [PILOT_GUIDE.md 第8-11節](PILOT_GUIDE.md#pilot-release-review)。**成功3・失敗3・保留18。最終判定：配布不可。** 前節の2/0/22はその時点の履歴として保持する。

### Git・対象版の差分

main / HEAD `5e60980`。追跡14ファイルの既存変更と未追跡9ファイルがあり、ステージングなし。既存の変更を破棄していない。今回の変更はPILOT_GUIDE.mdと本ファイルのみ。コード/テスト/設定/SQLには手を加えていないため、前回成功した19件・TypeScript・ビルド・模擬画面試験は維持し、今回は重複実行しない。

ローカルのコード、旧公開版の元コード、現在配信される公開JSを照合した。ローカルにはパスワード再設定、開けるデータ説明、JSON持ち出し、保存ボタン式のプロフィール設定、自動振り返りの説明がある。配信JSにはこれらの新UI/APIマーカーがなく、旧版には「データについて」の表示だけ、表示名/目標をonChangeで保存する処理がある。SDKに再設定メソッドが含まれるだけで、アプリの再設定機能が公開済みとは判断していない。

**未認証GET https://habit-helper-black.vercel.app/api/export は404、Content-Typeはtext/plain。** 本番ページ自体は200。公開版にエクスポート呼び出しがないという差分と一致する。DB/RLSの不具合とは断定せず、DBや公開環境は変更していない。以前の/api/dataの401成功は維持するが、配布予定の新版にはexportが必要なので、ENV-03は「新版API未反映」の失敗へ更新した。

### 管理画面の読み取り結果

| 項目 | 結果 |
| --- | --- |
| Vercelブラウザ用変数 | VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYともAll EnvironmentsでProductionを含む。値はマスク状態のまま。接続先/種類の照合はユーザー待ち |
| Vercel API用変数 | SUPABASE_URL / SUPABASE_PUBLISHABLE_KEYはProduction・Preview・Developmentに個別設定がある。優先参照されるProductionの値の一致は未確認 |
| 既存サーバー秘密変数 | SUPABASE_SECRET_KEYが3環境にあることを名称だけ確認。現コードは参照しない。VITE_付きではなく、値の表示/削除/追加なし |
| フロントへの秘密鍵 | その名称のVITE_変数は一覧になし。前回の公開JS混入検査の成功は維持する。マスクされた現在のVITE_値の種類までは断定せず、値の照合待ち |
| フィードバック | Vercelの一覧にもVITE_FEEDBACK_URLなし。実フォーム/担当/保持期間は未確定のまま |
| SMTP | Enable custom SMTP OFFを確認。SMTP-01は失敗。配布用サービスの認証/宛先制限/上限はSMTP-02保留 |
| Email/テンプレート | Email ENABLED、Confirm email ON、新規登録許可ON。登録/再設定の両標準プレビューのリンクがConfirmationURL。SMTP-03成功。メール送信/受信は未実施 |
| Site URL | 本番URLと一致。RED-01成功 |
| Redirect URLs | 本番とlocalhost:5173/5175、および本番URLとlocalhostが結合された宛先の計4件。手順で使う127.0.0.1:5175は未登録。再設定戻り先の許可/実復帰も未検証で、RED-02失敗。URLの追加/削除/保存はしていない |
| Leaked Password Protection | security診断complete、disabledのwarningを現在も確認。24チェック外の要対応事項。変更/課金なし |

今回の診断対象は漏えいパスワード保護。既知のHealthy、RLS有効、anon拒否、未認証data APIの401は再実施していない。新たなDBカタログSQL・verify/schemaも実行していない。

SMTPがOFFでも標準のメールテンプレート自体は正常であり、「SMTP送信設定の失敗」と「認証/テンプレート確認の成功」は別々に記録する。標準SMTPの宛先制約により、組織メンバー外の友達・家族への配布を成功扱いにしない。[SupabaseのSMTP制約](https://supabase.com/docs/guides/auth/auth-smtp)

漏えいパスワード保護の対応先：[Supabaseの公式説明](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)。管理者が利用可否と対応を判断し、今回勝手に有効化やプラン変更を行わない。

### ユーザー確認と残課題

SMTPの状態やSite URLは閲覧できたので、これらの確認を改めて依頼しない。残る伏せられた値についてだけ、Productionの①URLと対象プロジェクトの一致、②Publishable種類と同一プロジェクト、③優先されるSUPABASE_側との一致、④最後の保存と配信の順序、を一括で本人に確認してもらう。返答は「一致している/未設定/不明」のみ。実値、キーの一部、画像、JWT、パスワード、SMTP認証情報は要求しない。

実メール、実A/Bの取得と書き込み拒否、iPhone/Android実機、実フォームの導線/受信はすべて未実施。/api/dataの401や設定画面の表示から、これらの成功は推測しない。SMTP/Redirect/パスワード保護の対応方針、新版のレビューと対象版確定、未コミット変更の反映許可も残る。今回、公開反映、commit/push、メール送信、実ユーザー登録、設定保存、実データ操作、DB/スキーマ変更は行っていない。

<a id="stage-one-results"></a>

## 2026-12-05：配布準備・第1段階（Asia/Tokyo）

**7項目・24チェックは成功3、失敗3、保留18。配布不可。** 当日のローカル品質・公開URL・Supabaseメタデータを確認した。管理画面の変数値・SMTP/Redirectは今回再照合していないため、12月4日の閲覧結果を日付付き履歴として維持し、未確認を推測で成功にしていない。

### ローカルコード・文書

- PILOT_GUIDE.md、PILOT_TEST_RESULTS.md、AUTH_SETUP.md、package.json、環境変数の名称一覧、git status/diffを確認した。
- main / HEAD 5e60980、追跡14件＋未追跡9件＝23ファイルの未コミット変更、ステージングなし。
- 分類はアプリ本体12、API3、テスト2、文書4、起動設定/環境変数の見本2。個別一覧はガイド第8-12節に記録した。
- 今回の作業開始時点で、記録文書2ファイル以外の49ファイルは前回と同じ内容ハッシュ。既存のアプリ/API/テスト変更は維持する。今回編集するのはガイドと本ファイルのみ。
- .env.localの名称はVITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYのみ、Git無視対象。.env.exampleはこの2つ、任意のVITE_FEEDBACK_URL、サーバー公開設定のSUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / SUPABASE_ANON_KEYを説明する。実値は表示/記録していない。

### 今回実行したローカル試験

| コマンド | 結果 |
| --- | --- |
| node --test tests/habit-utils.test.mjs tests/api.test.mjs | 19/19成功、失敗/skip/todoなし。APIはモック |
| node node_modules/typescript/bin/tsc --build | 成功 |
| node node_modules/vite/bin/vite.js build | 成功。JS 511.27kB / gzip 144.55kB、500kB超警告と処理時間の通知あり |

通信拒否のEACCESログは模擬エラー分類テストの出力であり、実接続失敗ではない。削除/リセットのテストはモックであり、本番データを削除していない。lintスクリプトなし。実ブラウザ/実スマホ試験は今回未実施で、以前の模擬ブラウザ成功と区別する。

### 本番URLのGETと機能差分

https://habit-helper-black.vercel.app/ に資格情報なしのGETだけを送った。

| パス | 結果 |
| --- | --- |
| / | 200 HTML |
| /api/data | 401 JSON、個人データなし |
| /api/habits | 401 JSON、個人データなし |
| /api/records | 401 JSON、個人データなし |
| /api/profile | 401 JSON、個人データなし |
| /api/export | 404 text/plain |

公開JSも200で取得でき、新しいパスワード再設定UI、データ説明dialog、export API呼び出し、設定保存ボタンのマーカーはいずれもない。一方、ローカルには4機能があり、旧元コードのonChange保存から保存ボタン式へ変える差分がある。現在の公開版はこの改修を反映していない。デプロイ元commitを当日管理画面で取り直していないため、機能の照合結果を新規のcommit同定と誤記しない。

ローカルViteはdata/habits/records/profile/exportとhabits/:idに対応。静的distだけではAPIは動かない。401は未認証拒否の成功を示すだけで、Production変数の一致や認証後のCRUD・実A/B分離を証明しない。exportの404は未公開の差分であり、DB/RLSの故障と断定して変更しない。

### Supabaseの当日読み取り

対象ntmswfrxqkztztlqzilkはACTIVE_HEALTHY。DBカタログのSELECTでusers/habits/habit_recordsの存在とRLS有効を確認。anonの各テーブルのSELECT/INSERT/UPDATE/DELETE権限はすべてなし。

authenticatedのポリシーは11件で、users.idまたはhabits/records.user_idがauth.uid()と一致する条件。UPDATEはUSINGとWITH CHECK、INSERTはWITH CHECKがある。usersはSELECT/INSERT/UPDATE権限のみ、habits/recordsはRLSで本人に限定したCRUD。実ユーザーのデータ行は取得していない。実A/Bの試験は保留。

security/performance/health診断はすべてcomplete。残る指摘は以下。無断の設定/索引/ポリシー変更はしない。

- セキュリティwarning：Leaked Password Protection無効、1件。[対応説明](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)
- 性能warning：auth.uid()の行ごと評価、11ポリシー。[診断説明](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan)
- 性能info：複合外部キーのカバー索引不足、1件。[診断説明](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)

### 第2段階へ引き継ぐ項目

ENV-01・SMTP-03・RED-01の過去の成功は維持する。失敗はENV-03（新版export未公開）、SMTP-01（12月4日にCustom SMTP OFF）、RED-02（同日に結合URLとローカル許可先の不足）。18件の保留を進めるには、Production値の本人照合、使用する検証URL/版、SMTP/Redirect/漏えいパスワード保護の対応案、実フォームと担当/保持期間、試験と反映の許可が必要。

前回の手動ブラウザ照合の続行は今回行わず、第2段階へ保留として引き継ぐ。新しい値の一致報告もまだ受けていない。設定の修正、メール送信、専用アカウント作成、実A/B・実機試験、commit/push/公開反映は今回の範囲外。

今回変更したのは文書2ファイルだけ。ビルド生成物は無視対象で更新される。commit/push/deploy/redeploy/promote、DB/RLS/SQL定義変更、schema/verify/Migration、管理設定変更、メール送信、実登録、本番データの作成/変更/削除は行っていない。DBカタログSELECTは読み取りであり、既存データを変更していない。

<a id="stage-two-results"></a>

## 2026-12-05：配布準備・第2段階の管理設定

**24チェックは成功3・失敗3・保留18を維持。配布不可。** 第1段階で成功したDB/接続先/HTTP/テスト/型/ビルド確認は繰り返していない。設定を直したのではなく、管理画面の未解決事項を読み取り確認した記録である。

| 依頼された総合項目 | 結果 | 根拠・保留条件 |
| --- | --- | --- |
| Vercel環境変数 | 保留 | Production対象のVITE_2項目とサーバー公開設定は存在。値はマスクのままで、同一プロジェクト/Publishable種別/サーバー側との一致は未確認 |
| SMTP | 失敗 | Enable custom SMTP OFF。送信元一致・提供先の送信者/ドメイン認証・外部宛先制限・上限は未確認 |
| Email設定 | 保留 | Email ENABLED、Confirm email ON。標準テンプレート確認は既存の成功を継承。再設定の実利用準備は本番画面未反映/戻り先未確認のため保留 |
| Redirect URLs | 失敗 | 結合URLが残り、127.0.0.1:5175と専用recovery=1許可は明示なし。実メールリンクでの許可/復帰は未試験 |
| Leaked Password Protection | 無効 | Attack ProtectionのDISABLEDを確認。変更なし |
| フィードバック設定 | 保留 | VITE_FEEDBACK_URLなし。フォーム保存先・閲覧者・保存期間・削除方法の決定済み情報がなく本人確認待ち |

元のSMTP-03成功は、Email/Confirm emailと標準確認リンクの設定に限る。今回の「Email設定」総合はパスワード再設定を利用できる準備まで含むため保留としており、成功済みの設定を未実施扱いに戻してはいない。

### Vercelの時系列と配信版

ログイン済みのHabit Helper管理画面を閲覧できた。VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYはAll Environments、SUPABASE_URL / SUPABASE_PUBLISHABLE_KEYは環境別に存在。SUPABASE_ANON_KEY / VITE_FEEDBACK_URLは一覧になし。現APIはサーバー側を優先する。VITE_に管理キーの名称がないことだけで値の種類を保証しない。既存SUPABASE_SECRET_KEYはサーバー専用名で存在するが現コードは使わず、今回その値を表示/削除していない。

VITE_2項目はAdded Oct 1、Productionのサーバー2項目はUpdated 2d ago。後者の正確な保存日時は表示から確定できなかった。現行は9hLsPBQDr4tGfWj5EpZhqQFxpbo6、Ready/Latest、Production/Current。mainとcommit **5e60980c53e25441d5cc4960fd135bbaf6a7514f** へのRedeployリンクを実際に確認した。配信詳細/一覧の日時表示は2026-12-03 01:53:42 JST、実行時間13s、作成欄は2d ago。

変数も配信も同じ相対日付のため、最後の保存が配信に先行したという判定は保留。精密な日時を取得したことにはしない。マスク値はReveal/編集/キー取得で開いていない。正確な順序と値の一致は本人が登録記録等で確認し、不明なら不明とする。

ローカルの再設定UI・データ説明・JSON・保存ボタン式設定は未コミットで、この旧公開commitには含まれない。/api/exportの404は第1段階の実確認を維持し、今回はHTTPを再試験していない。反映候補はガイド第8-13節に実行16ファイル＋テスト/文書/見本7ファイルの全23件を整理した。新規の未追跡ファイルも含め、.env.localや実値は含めない。

### Supabaseの未解決事項

Custom SMTPはOFFのまま。秘密欄を見る目的でONにしていない。Rate Limitsのメール制限項目は閲覧したが、配布時に適用する上限や提供先の制約は確定していない。SMTPホスト/ユーザー名/パスワードを取得・表示・記録していない。予定送信元の決定状況も本人確認待ち。

Site URLは既知の本番URLと一致する表示。Redirectは本番ルート、localhost:5173、localhost:5175、本番URLとlocalhostを結合した1件の計4件のまま。実際に使うoriginと回復戻り先に照らした整理案が必要。許可リストの見た目だけで実リンクの拒否/成功を報告しない。登録/回復テンプレートのConfirmationURL確認は以前の記録を継承し、繰り返していない。実際の確認/回復リンクは扱っていない。

Leaked Password ProtectionはAttack ProtectionでDISABLEDと確認。第1段階の警告と一致する。[公式の対応説明](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)と利用可否を踏まえて別途方針を決め、無断の保護/プラン変更はしない。

### 第3段階への引き継ぎ

環境変数の本人照合、SMTP/送信者認証の設定案、Redirect整理案、漏えいパスワード保護の対応方針、実フォームのデータ取扱いを確定する。反映する版を確定後、自動テスト19件・TypeScript・ビルドと模擬ブラウザ試験をその版で再確認する。今回その再実行やcommit/push/公開はしていない。

両管理画面へのログインは不要だった。手動確認は、伏せられたProduction値の照合と正確な保存順序、予定送信元/SMTPサービスの決定状況、フォーム4項目の決定状況だけを一度に本人へ依頼する。結果は一致/未設定/不明、決定済み/未定のみでよい。秘密値・画像・JWT・認証リンク・SMTP認証情報は求めない。

今回の変更はPILOT_GUIDE.mdと本ファイルの追記だけ。管理画面では閲覧/ページ移動のみで、設定保存、送信、実登録、DB/RLS/SQL操作、本番データ操作、commit/push/deploy/redeploy/promoteは行っていない。

<a id="stage-three-results"></a>

## 2026-12-05：配布準備・第3段階のデプロイ判断

**公開は実行しない／ユーザー確認待ち。配布不可。** 第2段階のProduction環境変数・接続先一致が保留、SMTP・Redirectが失敗のままなので本番へ進めない。Leaked Password Protection無効も配布前の警告として維持する。commit/push/公開の明示許可は受けていない。

### 差分・公開候補

git status、diff --stat、diff --check、ブランチとリモートを確認した。main / HEAD 5e60980c53e25441d5cc4960fd135bbaf6a7514f、originのfetch/push先はGitHub taishi1006-del/habit-helper。リモートURLの認証情報/クエリなし。ネットワークのfetch/pushはしていない。追跡14＋未追跡9＝23ファイル、ステージングなし、空白エラーなし。

公開候補の全23ファイル（実行16＋テスト/文書/見本7）はガイド第8-13節の一覧に対応する。不要な生成物・ログ・実.envの差分はなく、既存のアプリ/API/テスト変更を保持する。最新版は未コミットなので公開用の新SHAは未作成。現在の5e60980を再デプロイするだけでは新機能は入らない。設定確認と別途許可後に、既存main運用で対象版を確定する。

### 今回実行した試験

| 試験 | 結果 |
| --- | --- |
| node --test tests/habit-utils.test.mjs tests/api.test.mjs | 19/19成功、失敗/skip/todoなし。API通信はモック |
| node node_modules/typescript/bin/tsc --build | 成功 |
| node node_modules/vite/bin/vite.js build | 成功。JS 511.27kB / gzip 144.55kB、500kB超警告あり |
| 既存Playwright/Edge・URL未設定 | 模擬Auth/DBの全シナリオ成功 |
| 同・ダミーHTTPSフィードバックURL設定 | 同じシナリオとリンク属性確認成功。外部フォームへ送信なし |
| ダミー設定のローカルHTTP | トップ/manifestは200、data/habits/records/profile/export/habits/:idは未認証401 JSON |
| manifestの生成物 | JSON有効、Habit Helper名・iconsあり、参照アイコン実ファイルあり |

追加インストールなし。模擬ブラウザは390pxで操作し、既存の320〜1280pxの表示確認も含む。再設定の受付/エラー/回復画面、設定入力時0回と保存1回、失敗再試行、説明dialog、JSON、習慣CRUD・達成/取り消し・メモ・頻度・再ログイン等が成功。意図的な400/503以外のConsole/Pageエラーなし。

EACCESは模擬した拒否の分類試験、SDKの未来時刻警告は模擬リンクの固定期限と時計に起因する。実サービス障害を確認したものではない。127.0.0.1:5187/5188の試験サーバーは終了済み。実ユーザー・メール・本番データ・利用者用サーバーは使用/操作していない。

### コードと秘密情報

再設定、説明、JSON、設定保存、任意フィードバック、未認証401、検証済みuser.idによる所有者決定をコードと試験で確認。エクスポートは本人条件＋本人JWT＋RLS、ページング、明示マッピング、no-store。クライアント本文のuser_idを所有者として採用せず、記録作成時は習慣所有者も確認する。現時点で追加機能の実装は不要と判断し、アプリ/API/テストコードは変更していない。

差分を含む非無視ファイルと生成JSの52ファイルの検査では、Secret形式、service_role JWT、GitHubトークン、ソースに直書きしたローカル公開キー実値の検出なし。値そのものは出力していない。.env.localはGit管理外、dist/node_modulesの追跡も0。これは未確認のProduction値や実運用ログを保証する検査ではない。

### 公開後確認は未実施

今回は公開していないため、新commit・新deployment ID・公開後の確認結果はない。公開予定URLは既存のhttps://habit-helper-black.vercel.app/、既知の旧Productionは9hLsPBQDr4tGfWj5EpZhqQFxpbo6 / 5e60980。以前の旧版の200/401やexport 404を、新版公開後の検証結果にはしない。

ガイド第8-14節に、公開対象commit/project/Productionの実行直前照合と、トップ200、manifest.webmanifestの200/JSON、未認証4 APIの401、exportの存在/401、公開JSの最新版マーカーと管理キー非混入を確認する10項目の読み取りチェック欄を用意した。全項目が未実施のまま。GETだけで実施し、実メール・実A/B・実機の成功へは加算しない。

### 残る条件と第4段階

ローカルテスト/型/ビルド/差分特定/今回の秘密情報検査は成功。Production値・Vercel/Supabaseの一致は保留、SMTP/Redirect条件は失敗。これらが解消され、対象版と公開操作が明示的に許可されるまでデプロイしない。既存の24チェックは成功3・失敗3・保留18を維持。

第4段階では別途許可後、専用アカウントで実メールの登録/確認/再設定、両本人の取得成功を前提とする実A/B分離・相手ID操作拒否、iPhone/SafariとAndroid/Chromeの保存/セッション/回復/持ち出し、実フォーム受信を確認する。今回は全て未実施。

今回の編集は文書2ファイルだけ。コード/環境変数/DB/RLS/SQL/Supabase設定の変更、メール送信、実登録、本番データの作成/変更/削除、commit/push/deploy/redeploy/promoteは行っていない。

<a id="settings-review-results"></a>

## 2026-12-09：未達管理設定の再確認と変更許可待ち

**配布不可。成功3・失敗2・保留19。** 設定は保存していない。今回新しく確認できたのは保存順序と無料プランの保護機能制約。Redirectの失敗判定を根拠不足として保留へ訂正したが、設定の修正完了や実動作成功ではない。以前の記録は履歴として保持する。

### Vercel環境変数

| 確認対象 | 判定 | 根拠・残る条件 |
| --- | --- | --- |
| Production対象のVITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEYの存在 | 一致 | All EnvironmentsでProductionを含む |
| 値・接続先・公開キー種別・画面/APIの一致 | 不明 | 値をマスクから開いていない。本人の照合結果待ち |
| 保存順序 | 一致 | 日時詳細を確認し、Productionのサーバー公開設定2項目が現行Production作成より前と照合 |

ProductionのSUPABASE_URLは12月3日01:49:45、SUPABASE_PUBLISHABLE_KEYは同01:49:28、現行ProductionのCreatedは同01:53:27（すべてJST）。VITE_2項目の追加日は10月1日。前回の相対日時だけでは不明だった順序を、今回詳細表示で確認した。ENV-02全体は値/種類/接続先が未確認なので保留。

現行は9hLsPBQDr4tGfWj5EpZhqQFxpbo6、Production Current / Ready Latest、main / 5e60980c53e25441d5cc4960fd135bbaf6a7514f。最新版は依然未コミット・未公開。SUPABASE_ANON_KEYは一覧になく、現在のPublishable構成では追加不要。既存サーバー専用名のSecret設定は現コードでは使わず、値の表示/削除/変更はしていない。VITE_にSecret名がないことだけで実値の安全性を保証しない。

### Supabaseメール・URL・保護

- EmailプロバイダーとConfirm Emailは有効の表示で一致。
- Custom SMTPは無効で未設定。予定送信元との一致・認証済みドメイン・外部宛先制限・送信上限は不明。秘密欄を見るための有効化はしていない。
- Site URLは既知の本番originと一致。Redirect一覧は従来の4件で、未使用の結合URLが残る。
- [公式Authソース](https://github.com/supabase/auth/blob/master/internal/utilities/request.go)には同一origin/loopbackを許可する分岐があるため、回復専用URL等の明示登録がないことだけでは失敗と断定できない。ホスト側のAuthバージョンと実リンクは未検証。RED-02を失敗から保留へ訂正し、成功にしない。
- Leaked Password Protectionは無効。画面にPro以上が対象と表示され、現在はFree。無料プランを維持し、警告として残す。課金や保護設定変更は行わない。

### 変更前の具体案と一括確認

許可を求める設定変更は、URL Configurationの未使用の結合Redirect1件だけの削除。Site URLと正常3件を維持し、追加なしで4件から3件に整理する。ガイド第8-15節に対象・影響・維持内容を記載した。削除は未実行で、明示許可待ち。

Vercelの登録記録による一致/不明の回答と、SMTPの準備状況も一括で本人へ確認する。キー・パスワード・JWT・SMTP認証情報・確認リンクは求めない。未確認の値を上書きせず、SMTPは具体的な設定案と別途許可が揃うまで保存しない。

### チェック数・Git・再テスト

| 区分 | 成功 | 失敗 | 保留 |
| --- | --- | --- | --- |
| 公開環境 | 1 | 1 | 1 |
| SMTP | 1 | 1 | 1 |
| Redirect | 1 | 0 | 2 |
| 実メール | 0 | 0 | 3 |
| 実A/B | 0 | 0 | 5 |
| スマホ実機 | 0 | 0 | 4 |
| フィードバック | 0 | 0 | 3 |
| 合計 | 3 | 2 | 19 |

git statusは追跡14件＋未追跡9件＝23ファイル、ステージングなし。git diff --checkは成功。今回の更新対象は本ファイルとPILOT_GUIDE.mdのみで、既存のアプリ/API/テスト等の変更を維持する。

文書2ファイルを除く非無視49ファイルの内容ハッシュは作業前と一致。.env.localはGit無視対象。最新24チェックのID重複なし、合計24件/成功3・失敗2・保留19、両文書の参照先と行末空白なしも確認した。

今回依頼の「設定がすべて確認できたら」という再テスト条件は未達のため、自動テスト・TypeScript・本番ビルドの再実行は未実施。12月5日の19件/型/ビルド/模擬ブラウザ成功は過去の結果として保持し、今回の実行結果にしない。

公開候補23ファイルとmain/5e60980の基点はガイド第8-13節に整理済み。commitメッセージ案のみ：`feat: prepare Habit Helper for private testing`。新commitは作成せず、公開対象版の最終確定は設定確認後とする。

残るブロッカーはSMTP、Vercel実値照合、回復先の実動作、旧公開版、実メール/A/B/実機/フィードバック。設定保存、メール送信、登録、DB/RLS/SQL変更、commit/push/deploy/redeploy/promoteは今回行っていない。

<a id="pilot-readiness-results"></a>

## 2026-12-09：少人数配布に向けた公開版の照合

**配布不可。24チェックは成功3、失敗2、保留19。** 項目別の根拠は [ガイド第8-16節](PILOT_GUIDE.md#pilot-readiness) を参照。今回のGETは現行のProductionを対象とした。配布候補版は未公開で、公開後の実試験は保留。

### 実際のHTTPと配信内容

対象は [habit-helper-black.vercel.app](https://habit-helper-black.vercel.app/)。直近のVercel管理画面のProduction Currentは `main` の `5e60980c53e25441d5cc4960fd135bbaf6a7514f`。同じcommitを指定した今回のGitHub照会ではVercelの成功ステータス1件を確認した。

| 確認対象 | 実測結果 |
| --- | --- |
| `/`、`/manifest.webmanifest` | HTTP 200。manifestの名前・アイコン項目あり |
| `/api/data`、`/api/habits`、`/api/records`、`/api/profile` | 未認証GETでHTTP 401 JSON |
| `/api/export` | HTTP 404。ENV-03は失敗のまま |
| トップが参照する同一originの公開JS 1本 | 対象SupabaseのホストとPublishable Key 1組を検出。Secret形式およびService Role JWTの検出なし。再設定、データ説明、JSON、設定保存の新版UIに対応する文言は検出されなかった |
| 対象Supabaseの公開Auth設定 | 配信JSで検出した公開キーを使った読み取りGETでHTTP 200。Email有効、メール確認必須 |

公開キーは通信時にだけ扱い、出力には検出数と成否を記録した。Supabaseの接続済み管理ツールでも対象プロジェクトが `ACTIVE_HEALTHY` と確認できた。ENV-02は画面側まで確認済み。未認証401はサーバー側の接続先・キーの正しさやA/B分離の根拠に含めない。

### 引き継いだ証拠と今回の保留

Custom SMTP無効、Site URLの一致、登録と回復テンプレートの検証リンク、Leaked Password Protection無効かつFreeでは利用不可、`VITE_FEEDBACK_URL` 未設定は直近の管理画面記録を継承した。SMTP提供側の外部送信可否と上限、専用A/Bによる実メール・回復・保存・分離、両スマホ実機、フィードバックの実受信は保留。

`main` の基点と未コミット23ファイルの構成は前回と一致。記録書2本を除く49ファイルの内容ハッシュも前回と一致した。自動テスト19件、型チェック、ビルド、模擬ブラウザ試験の前回結果を継承した。設定と新版の公開には一括で確認を依頼。設定保存、メール送信、登録、テストデータ保存、commit、push、デプロイは未実施。

<a id="pilot-resume-settings-results"></a>

## 2026-12-09：API・SMTP・Redirectの確認を再開

**配布不可。24チェックは成功3、失敗2、保留19。** 成否を変更できる新証拠は得られなかった。今回は未解決の設定に絞って確認し、前回の公開HTTP・公開JS・ローカル検証を引き継いだ。

| 項目 | 記録 |
| --- | --- |
| Vercel Production | 管理画面のCurrentは [Habit Helper](https://habit-helper-black.vercel.app/) の `5e60980c53e25441d5cc4960fd135bbaf6a7514f`。API側は `SUPABASE_URL` と `SUPABASE_PUBLISHABLE_KEY` を優先し、管理画面でも両方Productionに登録済み。両欄とも非公開のため、正しい組み合わせかは **不明**。未認証401の既存記録は照合の根拠にしない |
| Supabase SMTP | Custom SMTPは **未設定**。Rate Limits画面ではメール上限欄が編集不可。標準送信のチーム宛先制限と毎時2通は公式仕様。利用するSMTP提供先・送信元認証・外部宛先と上限は **不明**。[公式資料](https://supabase.com/docs/guides/auth/auth-smtp) |
| Redirect URLs | 未使用の結合URLは **未削除**。現行一覧は4件で、対象1件と正常3件を確認。変更許可と、再設定の実メールによる復帰が保留 |
| フィードバック | `VITE_FEEDBACK_URL` は **未設定**。招待時の個別連絡を問い合わせ・任意の感想・削除依頼の窓口に使う案。担当の承諾待ち |

`main` と公開候補23ファイルの構成は前回と一致し、記録書2本以外の49ファイルは内容ハッシュも前回と一致。前回成功した自動テスト19件、TypeScript、ビルド、模擬ブラウザは再実行していない。承認後の新版で公開commitと `/api/export` の401を照合する。実メール・専用A/B・iPhone/Androidは未実施。今回確認した設定は読み取りのみ。

次の手元確認は、API側の登録記録の照合または対象2変数の置き直しの許可、SMTPサービスの準備、結合URL1件の削除可否、招待窓口の担当確認。公開と実試験の許可は別に記録する。[実施手順](PILOT_GUIDE.md#pilot-resume-settings)

<a id="pilot-field-test-results"></a>

## 2026-12-10：返信内容と公開候補の確認

**配布不可。24チェックは成功3、失敗2、保留19。** 今回の返信は選択肢を記した状態で、設定の照合結果や変更・公開・実試験の許可は未確認。前回の判定を引き継ぐ。

| 項目 | 結果 |
| --- | --- |
| Vercel・SMTP | API用2変数は照合結果待ち。Custom SMTPは前回確認で未設定。今回は設定・対象版の変更情報がないため、前回の管理画面・HTTPの証拠を継承 |
| Redirect・窓口 | 結合URL1件の削除許可、問い合わせ・感想・削除依頼先の決定を確認できていない |
| Git・ローカル試験 | `main` / `5e60980c53e25441d5cc4960fd135bbaf6a7514f`。公開候補23ファイル。文書2本以外の49ファイルの内容ハッシュは前回と一致し、`git diff --check` は成功。自動テスト19件、型、ビルド、模擬ブラウザは前回の成功を継承 |
| 公開と実地試験 | 前回確認の [本番URL](https://habit-helper-black.vercel.app/) の `/api/export` は404。新版公開と未認証401の確認、実メール、A/B、両方のスマホ試験は保留 |

設定保存、Redirect削除、commit・push・デプロイ、アカウント登録、メール送信、実データ操作は今回未実施。操作の順番と各成功条件、参加者案内文案を [ガイド第8-18節](PILOT_GUIDE.md#pilot-field-test) に記載した。

<a id="pilot-owner-confirmation-results"></a>

## 2026-12-10：管理画面と配信状態の本人確認

**配布不可。24チェックは成功3、失敗2、保留19。** 以下は今回担当者から報告を受けた結果。

- ProductionのAPI用2変数は登録済みで非公開。画面と同じSupabaseプロジェクトの値かは照合できず、ENV-02は保留。匿名の401は値照合の証拠に含めない。
- Custom SMTPは未設定。使えるサービス、認証済み送信元、外部宛先、上限は未確認。SMTP-01は失敗、SMTP-02は保留。
- Site URLは本番と一致。結合Redirect URL1件は残存し、削除は保留。再設定の戻り先は実メール未試験。
- [本番](https://habit-helper-black.vercel.app/)は `5e60980`。トップ200、未ログインの `/api/data` は401、`/api/export` は404。ENV-03は失敗のまま。
- 窓口は未決定。公開と専用A/Bによる実地試験は保留。登録、確認・再設定メール、架空データの保存、画面・JSONの分離とiPhone・Android実機は未試験。

今回の作業は本人の報告を記録した。HTTPとローカル試験の再実行、管理設定の変更、本番反映、メール送信、登録、データ保存は未実施。[判定と次の操作](PILOT_GUIDE.md#pilot-owner-confirmation)

<a id="pilot-ten-task-results"></a>

## 2026-12-10：配布準備10タスクの一括確認

**少人数配布は不可。** 10タスクは完了3件（1・2・6）、保留7件（3〜5・7〜10）。6は案内の作成が完了し、窓口の確定は保留。24チェックは別集計で **成功3、失敗2、保留19**。前回から成否の変更はない。

| # | 結果 | 確認したこと・残る条件 |
| --- | --- | --- |
| 1 | 完了 | 前回の23ファイルと実差分が一致。追加・欠落0件、ステージング0件。今回の追記は予定内の文書2本 |
| 2 | 完了 | 文書以外49ファイルは前回と同一。自動テスト19件・型チェック・本番ビルド・模擬ブラウザは前回の成功を継承。変更の影響を受けるテストはなし |
| 3 | 保留 | ProductionのAPI用2変数は非公開で一致不明。同一SupabaseのProject URLと対応するPublishable Keyに揃える案を記録。再設定の許可欄は空欄 |
| 4 | 保留 | SMTPは未設定。提供元候補の公式条件、認証済み送信元・外部宛先・上限の確認手順を整理。使える提供元と設定許可は未確定 |
| 5 | 保留 | 前回確認で結合URL1件が残存。行の指定と削除後に残す正常なURLを明記。削除の許可欄は空欄 |
| 6 | 完了 | 利用目的、任意の感想、問い合わせ・削除依頼を含む案内を作成。担当者と連絡先を差し込める下書き |
| 7 | 保留 | `main` → Vercel Habit Helper Production。設定・公開許可が未確定。新版のcommitなし |
| 8 | 保留 | 新版の未認証401は未確認。最終確認済みの `5e60980` はトップ200、`/api/data` は401、`/api/export` は404。現行版の結果を継承 |
| 9 | 保留 | 新版・専用A/Bの登録・メール送信・架空データ保存の許可待ち。操作順と成功条件を用意済み |
| 10 | 保留 | 両スマホ実機・窓口の確認待ち。iPhone/SafariとAndroid/Chromeの操作順と成功条件を用意済み |

24チェックで成功はENV-01、SMTP-03、RED-01。失敗はENV-03とSMTP-01。ほかは保留。既存のHTTP確認、SMTPやRedirectの状態は前回の記録を使い、同じ版・設定での再確認は行っていない。設定保存、commit、push、デプロイ、メール送信、登録、データ保存は未実施。

担当者・操作先・作業内容と参加者向け案内は [ガイド第8-20節](PILOT_GUIDE.md#pilot-ten-task-preparation) に記載。

<a id="pilot-resume-dec12-results"></a>

## 2026-12-12：公開候補の照合と送信元の準備

**少人数配布は不可。24チェックは成功3、失敗2、保留19。10タスクは完了3、保留7。** 成功はENV-01、SMTP-03、RED-01、失敗はENV-03とSMTP-01、残りは保留。

| 項目 | 今回の結果 |
| --- | --- |
| 公開候補・テスト | GitHubの `main` を読み取り確認し、ローカルの基点と同じ `5e60980c53e25441d5cc4960fd135bbaf6a7514f`。候補23ファイルと実差分の追加・欠落は0、ステージング0。文書を除く49ファイルの内容ハッシュは前回と一致。 `git diff --check` は成功。自動テスト19件・型・ビルド・模擬ブラウザは前回の成功を継承 |
| Vercel Production | APIが優先する2変数は前回確認で登録済み、実値の一致は不明。既存2件を同一Supabaseの値に揃える操作を準備。再設定の許可は未確認 |
| Supabase SMTP | 前回確認で未設定。独自ドメインを管理できる場合と既存メールのみの場合の候補を、公式の利用条件と送信上限で整理した。対象アカウント、外部宛先への送信可否と実受信、設定の許可は未確認 |
| Redirect・連絡窓口 | 前回確認で結合URL1件が残存。今回は削除の許可と窓口決定の回答が未確定 |
| 公開・実地試験 | 最終確認済みの本番 `5e60980` はトップ200、未認証の `/api/data` は401、`/api/export` は404。新版のHTTP、専用A/B、実メール、両スマホの試験は保留。前回と同じ版のHTTP再試験はしていない |

管理設定・公開・実地試験の許可は回答欄で未確定。今回実施したのはGitと記録の確認、送信サービスの公式条件の確認、手順書の追記。[操作先と担当](PILOT_GUIDE.md#pilot-resume-dec12)

<a id="pilot-mail-dec13-results"></a>

## 2026-12-13：Vercel保存確認と認証メールの候補見直し

**少人数配布は不可。24チェックは成功3、失敗2、保留19。** 成功はENV-01、SMTP-03、RED-01。失敗はENV-03とSMTP-01。ほかは保留。

| 項目 | 今回確認できたこと |
| --- | --- |
| Vercel | 本人がProductionの `SUPABASE_URL` と `SUPABASE_PUBLISHABLE_KEY` を保存。管理画面で両方の最近の更新表示を確認。値は非公開。Production Currentは保存前と同じデプロイで、配信commitは `5e60980c53e25441d5cc4960fd135bbaf6a7514f`。ENV-02は反映と実行時確認が残る。 `/api/export` の404は同じ配信版の過去の実測 |
| メール | Custom SMTPは本人報告で未設定。Brevoは本人の規約確認で見送り、Resendは公式規約の18歳条件で対象外。個人用Gmailを第一候補、iCloudメールを次の候補とした。個人利用・年齢・SMTPの公式条件を調査し、アカウントのアプリ用パスワードの利用可否と実受信は保留 |
| 公開差分とテスト | GitHubの `main` とローカルは同じ基点。候補23ファイルと実差分に追加・欠落なし。文書を除く49ファイルは前回の内容と一致。 `git diff --check` は成功。自動テスト19件・型・ビルド・模擬ブラウザは前回の成功を継承 |
| 残る作業 | SMTP設定と受信、窓口確定、本番公開と反映確認、専用A/B・スマホ実機。公開と認証メールの許可は今回追加されていない |

この回で行ったのは読み取り確認と文書の追記。操作画面と入力項目、標準SMTP・ローカルMailpitで確認できる範囲は [ガイド第8-22節](PILOT_GUIDE.md#pilot-mail-dec13) に記載した。SMTP設定、メール送信、commit、push、デプロイは未実施。

<a id="pilot-actual-mail-dec13-results"></a>

## 2026-12-13：公開版での確認メール実受信と公開前テスト

**少人数配布は不可。24チェックは成功7、失敗1、保留16。** 今回は公開中の既存版で、本人がテスト用アカウントを1回だけ新規登録し、確認メールの受信、確認リンクからHabit Helperへの復帰、ログインまで確認した。メールアドレス、パスワード、認証コード、確認リンク、メール本文、JWTは記録していない。

### 確認対象版と実メール結果

| 項目 | 結果 |
| --- | --- |
| 公開URL | [https://habit-helper-black.vercel.app/](https://habit-helper-black.vercel.app/) |
| Vercel Production | `main` / Current、commit `5e60980c53e25441d5cc4960fd135bbaf6a7514f` |
| 登録 | 成功。本人が新規登録を1回だけ実行し、確認メール送信案内を確認 |
| 受信 | 成功。本人が専用受信箱で確認メールを受信 |
| 復帰・ログイン | 成功。本人がメールリンクを開き、Habit Helperへ戻ってログイン済みホームを確認 |
| 再送・設定・公開 | 未実施。再送、SMTP再保存、設定変更、commit、push、deploy/redeployなし |

この成功は、上記の既存公開版に対する実測結果であり、未コミットの最新版候補や未反映のVercel API用環境変数の実行時確認には加算しない。

### 24チェックの更新

| 区分 | 成功 | 失敗 | 保留 |
| --- | ---: | ---: | ---: |
| 公開環境 | 1 | 1 | 1 |
| Supabase SMTP | 2（SMTP-01、SMTP-03） | 0 | 1（SMTP-02） |
| Redirect | 1 | 0 | 2 |
| 実メール | 3（MAIL-01〜03） | 0 | 0 |
| 実ユーザーA/B | 0 | 0 | 5 |
| スマホ実機 | 0 | 0 | 4 |
| フィードバック | 0 | 0 | 3 |
| **合計** | **7** | **1** | **16** |

SMTP-01は、本人からCustom SMTP有効・`smtp.gmail.com:587` 保存済みとの報告を受け、今回の実受信結果とも整合するため成功へ更新した。SMTP-02の送信者認証・外部宛先制限・残り上限は、管理画面を再確認していないため保留とする。ENV-02は、Vercel ProductionのAPI用2変数が保存済みでも、保存後の新版配信と本人API取得を確認するまで保留。ENV-03は、既存配信版の `/api/export` 404を失敗として維持する。

### ローカル候補の差分と影響テスト

| 確認 | 結果 |
| --- | --- |
| 公開候補 | HEAD `5e60980c53e25441d5cc4960fd135bbaf6a7514f` から追跡差分14件＋未追跡9件、合計23ファイル。認証/API/設定/JSON export/再設定/テスト/文書を含む |
| `git diff --check` | 成功。行末警告はWindowsのCRLF変換に関するGit表示のみ |
| `npm test` | 成功、19/19。API所有者、export、認証エラー、回復導線、習慣・記録・ストリークを含む |
| `npm run typecheck` | 成功 |
| `npm run build` | 成功。JS 511.27kBのサイズ警告のみ |
| `tests/browser-smoke.mjs` | 未実行。Playwrightパッケージがプロジェクト内にないため起動できず、アプリの試験失敗ではなくランタイム不足。依存追加は行っていない |

公開対象のcommit、mainへのpush、Vercel反映は、依頼文の「本番反映が許可済みなら」という条件だけでは明示許可を確定できないため未実施。新版を反映した場合に初めて、配信commitの照合、未認証 `/api/export` の401、ログイン後の本人データ取得を実行する。

### 残る確認と一括操作

パスワード再設定の実メール受信・新パスワードでの再ログイン、Bアカウント、A/Bの架空データ分離、画面/API/JSONの本人限定表示、iPhone/Safari・Android/Chromeの実機操作、連絡窓口の確定は未確認。今回の確認済みアカウントはA候補として継続利用できるが、A/B分離の合格にはBの別UIDと両者の本人取得が必要。

新版の公開許可後に、本人が受信箱・両実機・連絡窓口の決定を一度に行えるよう、操作順を [PILOT_GUIDE.md 第8-23節](PILOT_GUIDE.md#pilot-actual-mail-dec13) にまとめた。本人が扱う秘密情報はメールアドレス、パスワード、確認/回復リンク、JSONであり、記録・共有しない。少人数配布は、少なくとも新版の公開後チェック、再設定、A/B、両実機、窓口が完了するまで不可とする。

<a id="pilot-production-dec13-results"></a>

## 2026-12-13：本番反映、匿名API確認、本人取得の接続エラー

**少人数配布は不可。24チェックは成功8、失敗1、保留15。** 第8-23節の23ファイルを再照合し、commit・main push・Vercel Production反映まで実施した。

### 公開対象と配信commit

| 項目 | 結果 |
| --- | --- |
| 公開対象 | 第8-13節の23ファイルと完全一致。想定外の追加・欠落なし |
| commit | `11a1828d02870d7a446c3ebf3f6aae9ac6ab435d` / `feat: prepare Habit Helper for private testing` |
| push | GitHub `taishi1006-del/habit-helper` の `main` へ成功 |
| Vercel | Deployment `6n6ANjG7fE6isfXYuDaLzqBR9JYo`、Ready / Production / Current、Source `main`、commit `11a1828` |
| 環境変数 | `SUPABASE_URL` と `SUPABASE_PUBLISHABLE_KEY` のProduction存在と更新表示だけを確認。値は非表示・非記録 |

### 公開後HTTP

| URL | 結果 |
| --- | --- |
| `/` | HTTP 200、`text/html` |
| `/manifest.webmanifest` | HTTP 200、`application/manifest+json` |
| 未ログイン `/api/data` | HTTP 401、JSON |
| 未ログイン `/api/export` | HTTP 401、JSON |

`/api/export` は旧版の404から、新版で未認証401になったためENV-03を成功へ更新した。レスポンス本文や個人データは記録していない。

### ログイン済みAの取得結果

既存Aセッションで公開ページを再読み込みしたところ、ログイン状態は維持されたが、アプリ画面に「APIサーバーからSupabaseへ接続できません。APIサーバーのネットワーク接続とSupabase URLを確認してください。」と表示された。本人の習慣・記録・メモは読み取らず、値・JWT・レスポンス本文を記録していない。

これはVercel FunctionsからSupabase Auth/DBへ接続できたことを示さないため、ENV-02は保留。Production変数が存在することだけで、接続先・キーの一致を成功扱いにしない。設定変更、値の表示、再保存、再デプロイは行っていない。

### 24チェック更新

| 区分 | 成功 | 失敗 | 保留 |
| --- | ---: | ---: | ---: |
| 公開環境 | 2（ENV-01、ENV-03） | 1（ENV-02） | 0 |
| Supabase SMTP | 2 | 0 | 1 |
| Redirect | 1 | 0 | 2 |
| 実メール | 3 | 0 | 0 |
| 実ユーザーA/B | 0 | 0 | 5 |
| スマホ実機 | 0 | 0 | 4 |
| フィードバック | 0 | 0 | 3 |
| **合計** | **8** | **1** | **15** |

失敗1件はSMTP-01の過去履歴ではなく、SMTP-01は第8-23節で成功へ更新済み。今回の実効接続エラーはENV-02の失敗として記録した。接続先・キーの不一致、Vercel Functionsの外部接続、または別の実行時要因のどれかは未特定であり、値を表示・推測・変更していない。

### 本人テストの残り

Aは継続利用可能な既存テストアカウントだが、本人取得が成功するまでA/B判定には進めない。接続が解消した後、Bの別アドレス登録・確認、A/Bの架空データ保存、画面/API/JSONの本人限定表示、ログアウト切替、Aの再設定メールと新パスワード再ログイン、iPhone/Safari・Android/Chromeの実機操作、連絡窓口の確定を一括で実施する。手順と成功条件は [PILOT_GUIDE.md 第8-24節](PILOT_GUIDE.md#pilot-production-dec13) にまとめた。

この段階では、匿名API・配信commitの確認は完了したが、本人データ取得に失敗したため、友達・家族への少人数配布は不可。次の必要操作は、Productionの2変数の接続先・Publishableキーを本人が手元で照合し、値を共有せず接続エラーの原因を特定すること。修正や再保存が必要なら、対象と内容を先に確定してから行う。

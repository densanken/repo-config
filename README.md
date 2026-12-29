# repo-config

`densanken` の各 Repo の設定を管理します。
設定は [Safe Settings](https://github.com/github-community-projects/safe-settings) によって4時間ごとに同期されます。

| 設定                                       | ファイル                     |
| ------------------------------------------ | ---------------------------- |
| 全 Repo 共通の設定                         | `.github/settings.yml`       |
| Repo ごとの設定                            | `.github/repos/<repo>.yml`   |
| Ruleset                                    | `.github/rulesets/repos.yml` |
| issue の作成権限、Discussions、Fork の可否 | `.github/supplemental.yml`   |

## Ruleset を変更する

1. `.github/rulesets/repos.yml` を編集する
2. `pnpm run rulesets:generate` を実行し、生成された `.github/repos/` の変更とともにコミットする

## 注意

- Repo 名は大文字と小文字も含めて正確に書くこと
- Private Repo の記述は行わないこと
- YAML に無い Ruleset は削除されます

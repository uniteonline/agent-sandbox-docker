# agent-sandbox-docker

Готовая изолированная **non-root Docker-песочница** (MIT, 0 внешних Node-зависимостей) для безопасного запуска кодинг-агентов (**Claude Code**, **OpenAI Codex CLI**, **DeepSeek Harness (`dsh`)**, **OpenCode**).

Подготовлена инженерной командой **[Modelseed](https://modelseed.dev/trust/)** в ответ на реальные инциденты 2026 года: случайный `rm -rf` за пределами репозитория (ошибка трансляции путей Windows), zero-click RCE в десктопных расширениях, утечку `~/.ssh` / `.env` и износ SSD логами Codex (`~/.codex/logs_2.sqlite`).

---

## Какие уровни защиты включены по умолчанию

1. **Запрет монтирования `/` и `$HOME`**: лаунчер `agent-sandbox` программно откажется запускаться на корне диска или домашней директории.
2. **`--read-only` + `--cap-drop=ALL` + `no-new-privileges` + non-root (`1001:1001`)**: агент может писать только в `/workspace` и временные `tmpfs`.
3. **Защита SSD от багов логов Codex CLI**: `/home/agent/.codex` и `/home/agent/.claude` смонтированы в RAM (`tmpfs`), поэтому 37 ТБ/мес записи из SQLite-логов физически не касаются вашего SSD.
4. **Жёсткий белый список переменных среды**: в контейнер передаются только API-переменные (`OPENAI_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `*_BASE_URL`), а `AWS_SECRET_ACCESS_KEY`, `GITHUB_TOKEN`, `~/.ssh` и `~/.aws` физически недоступны.
5. **Маскировка `.env` (`--hide-dotenv`)** и режим полной изоляции сети (`--no-network`).

---

## Быстрый старт

```bash
git clone https://github.com/uniteonline/agent-sandbox-docker.git
cd agent-sandbox-docker

# 1. Собрать образ
docker build -t modelseed/agent-sandbox:latest .

# 2. Посмотреть итоговую команду запуска (dry-run)
node ./bin/cli.mjs --dir /path/to/your-project --hide-dotenv --dry-run

# 3. Запустить песочницу с любым OpenAI/Anthropic-совместимым шлюзом
export ANTHROPIC_BASE_URL="https://api.modelseed.dev"
export ANTHROPIC_AUTH_TOKEN="sk-scoped-project-key"
node ./bin/cli.mjs --dir /path/to/your-project --hide-dotenv
```

Или через `docker compose`:

```bash
PROJECT_DIR=/path/to/your-project docker compose run --rm agent-sandbox
```

---

## Рекомендуемая связка защиты на уровне API-ключа

Песочница защищает файловую систему и хост, а **ограниченный API-ключ** защищает бюджет и данные:
- Создавайте отдельный ключ на каждый проект с жёстким лимитом кредитов и предоплаченным балансом (невозможно уйти в минус при зацикливании агента);
- При работе с логами и клиентским кодом добавляйте `X-Modelseed-Privacy-Mask: on` или используйте наш открытый [llm-pii-mask-proxy](https://github.com/uniteonline/llm-pii-mask-proxy).

Полезные ссылки:
- [Modelseed Trust Center — транзитная маршрутизация и AGPL-3.0](https://modelseed.dev/trust/)
- [Верификация Prompt Caching и защита от подмены моделей](https://modelseed.dev/trust/cache-verification/)
- [Скачать установщик и CLI для Claude Code, Codex и Antigravity (`agy`)](https://modelseed.dev/downloads/)

---

## English Summary

`agent-sandbox-docker` is a hardened, zero-dependency MIT Docker sandbox launcher for AI coding agents (Claude Code, Codex CLI, DeepSeek Harness, OpenCode). It enforces `--read-only`, `--cap-drop=ALL`, `no-new-privileges`, non-root UID 1001, `tmpfs` mounts for `.codex`/`.claude` (preventing SSD log wear), optional `.env` shadowing, and an explicit env-variable allowlist so host SSH/AWS credentials never enter the container.

```bash
npm test
```

## License

MIT

# Battleship Command

Многопользовательский «Морской бой» в реальном времени. Backend — Express +
Socket.IO + PostgreSQL (Drizzle ORM), frontend — React + Vite + Tailwind +
shadcn/ui. Весь стек на TypeScript.

Это Node.js/TypeScript-проект, поэтому классического файла `.sln` здесь нет —
Visual Studio 2022 умеет открывать такие проекты напрямую через
**File → Open → Folder** (нужен установленный компонент "Node.js development"
в Visual Studio Installer), либо используйте VS Code / любой другой редактор.

## Требования

- Node.js 20.x ([nodejs.org](https://nodejs.org))
- PostgreSQL 14+ (локально или через Docker)
- npm (идёт вместе с Node.js)

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. База данных

Проще всего поднять Postgres через Docker (в проекте уже есть готовый
`docker-compose.yml`):

```bash
docker compose up -d
```

Либо используйте свой локальный PostgreSQL — просто создайте базу данных
`battleship` и пропишите к ней подключение в `.env` (см. шаг 3).

### 3. Переменные окружения

Скопируйте `.env.example` в `.env` и при необходимости поправьте строку
подключения:

```bash
cp .env.example .env
```

По умолчанию там уже стоит:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/battleship
PORT=5000
```

Это ровно то, что поднимает `docker-compose.yml` — если используете его, менять
ничего не нужно.

### 4. Применить схему БД

```bash
npm run db:push
```

Команда создаст все таблицы (players, games и т.д.) в базе данных согласно
`shared/schema.ts`.

### 5. Запуск в режиме разработки

```bash
npm run dev
```

Приложение поднимется на [http://localhost:5000](http://localhost:5000) —
Express отдаёт и API, и фронтенд (через встроенный Vite dev-сервер) на одном
порту.

## Продуктовая сборка

```bash
npm run build
npm run start
```

`build` соберёт фронтенд (Vite) и backend (esbuild) в папку `dist/`,
`start` запустит собранный сервер в режиме `production` на порту из `.env`
(по умолчанию 5000).

## Полезные команды

| Команда              | Назначение                                      |
| --------------------- | ------------------------------------------------ |
| `npm run dev`         | Запуск в режиме разработки с автоперезагрузкой  |
| `npm run build`       | Продуктовая сборка frontend + backend           |
| `npm run start`       | Запуск собранного продуктового сервера          |
| `npm run check`       | Проверка типов TypeScript (`tsc --noEmit`)      |
| `npm run db:push`     | Применить схему Drizzle к базе данных            |
| `npm run db:studio`   | Открыть Drizzle Studio — визуальный просмотр БД |

## Структура проекта

```
client/          React-фронтенд (Vite, Tailwind, shadcn/ui)
server/          Express-сервер, Socket.IO, REST API
shared/          Общие типы и Drizzle-схема (используются и клиентом, и сервером)
script/build.ts  Скрипт продуктовой сборки (Vite + esbuild)
drizzle.config.ts  Конфигурация Drizzle Kit (миграции/push схемы)
```

## Как это работает

- Игроки заходят только по имени, без пароля — при совпадении имени сервер
  сам добавляет суффикс (`Имя 2`, `Имя 3`, ...).
- Хост создаёт игру: выбирает размер поля (6×6–14×14) — состав флота
  пересчитывается автоматически под выбранный размер — и делает игру
  публичной или приватной (по ссылке/коду).
- Второй игрок подключается по ссылке, коду или из публичного лобби.
- Ходы происходят в реальном времени через WebSocket (Socket.IO).
- Статистика (победы/поражения/точность) сохраняется в PostgreSQL по имени
  игрока и переживает перезапуск сервера.

# api

A small task tracker API backed by Postgres. Set `DATABASE_URL` to the Postgres connection string. The service retries the connection every 2 seconds for up to 2 minutes; until connected, data routes and `/health` return 503. Listens on `PORT` (default 3000).

A task is `{ "id": number, "title": string, "status": "to-do"|"in-progress"|"done", "created": ISO timestamp }`.

## Endpoints

### GET /
Returns service description and endpoint list.

    curl http://localhost:3000/

### GET /health
Returns `200 {"ok":true}` when ready, otherwise `503`.

    curl http://localhost:3000/health

### GET /tasks
Returns an array of tasks.

    curl http://localhost:3000/tasks

### POST /tasks
Body: `{ "title": "string", "status": "to-do" }` (status optional, defaults to `to-do`). Returns `201` with the created task. `400` on invalid input.

    curl -X POST http://localhost:3000/tasks -H 'Content-Type: application/json' -d '{"title":"Write docs"}'

### PATCH /tasks/{id}
Body: `{ "status": "to-do" | "in-progress" | "done" }`. Returns the updated task, `404` if missing, `400` on invalid input.

    curl -X PATCH http://localhost:3000/tasks/1 -H 'Content-Type: application/json' -d '{"status":"done"}'

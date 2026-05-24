# TaskFlow

A browser-based task manager. No build step, no framework — just HTML, CSS, and vanilla JS with a Go backend.

## Stack

- Frontend: plain HTML + CSS + JavaScript
- Charts: Chart.js 4.4 (CDN)
- Backend: Go REST API at `http://localhost:8080`

## Structure

```
index.html
static/
  style.css
  script.js
```

## Running

Just open `index.html` in a browser. Make sure the backend is running at `http://localhost:8080` first.

To change the API URL, edit the `API` constant at the top of `script.js`.

## What's inside

- Sign up / sign in
- Create, edit, delete tasks — title, description, priority (1–5), status, due date
- Filter, sort, list/grid view toggle
- Bulk select — mark complete or delete multiple tasks at once
- Dashboard with KPI cards and progress bar
- Analytics — status breakdown, priority breakdown, creation timeline, completion rate, CSV export
- Calendar view for tasks with due dates
- Light/dark theme, saved in localStorage
- Keyboard shortcuts: `Ctrl+K` new task, `Esc` close modal

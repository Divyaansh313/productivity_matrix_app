# Personal Matrix Planner

A local-first productivity web app with a visual matrix board.

## Features

- Eisenhower matrix (Urgent vs Important)
- Additional matrices: Work, Career, Fitness, Shopping, Study
- Overview mode to view all tasks combined
- Create tasks with title/description
- Drag and drop tasks between quadrants
- Checklist-style tasks with checkbox completion
- Delete tasks
- Keyboard shortcuts: `N`, `1-4`, `D`
- Focus mode with full-screen dark timer dashboard (focus/short break/long break)
- Local persistence in `local_data/tasks.json`

## Run Locally

```bash
cd /Users/divyaanshjain/my_ws/productivity_matrix_app
python3 app.py
```

Open:

- http://127.0.0.1:8080

## Data Storage

Task data is stored in:

- `/Users/divyaanshjain/my_ws/productivity_matrix_app/local_data/tasks.json`

You can back up this file anytime.

## GitHub PR Workflow (Main-First)

This repository should use `main` as the only PR base branch.

```bash
cd /Users/divyaanshjain/my_ws/productivity_matrix_app
git fetch origin
git checkout main
git pull origin main
git checkout -b feature/<short-name>
```

After your changes:

```bash
git add .
git commit -m "<message>"
git push -u origin feature/<short-name>
```

On GitHub, open the PR with:

- `base: main`
- `compare: feature/<short-name>`

Important:

- Do not open PRs from `main` to `master`.
- Keep `master` only as temporary backup until one successful PR merge into `main`.
- After validation, remove old `master`:

```bash
git push origin --delete master
```

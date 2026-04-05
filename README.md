# Personal Matrix Planner

A local-first productivity web app with a visual matrix board.

## Features

- Eisenhower matrix (Urgent vs Important)
- Additional matrices: Work, Career, Fitness, Shopping, Study
- Overview mode to view all tasks combined
- Create tasks with title/description
- Drag and drop tasks between quadrants
- Mark tasks done/undone
- Delete tasks
- Keyboard shortcuts: `N`, `1-4`, `D`
- Focus mode (Q1 only) with built-in Pomodoro timer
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

# LLM Extraction Benchmark UI

A results page in plain HTML, CSS and JavaScript. No install or build step.

| File | What it does |
|---|---|
| `index.html` | Page structure and text |
| `style.css` | Colours, fonts, layout |
| `script.js` | Sample data, scoring, tables, filters and the answer form |
| `results.example.json` | The format `src/run.py` writes |

## Run it

From the project folder:

```
.venv\Scripts\python src\app.py
```

This loads your real results and lets you write answers. If you double-click `index.html` instead, it shows made-up sample data.

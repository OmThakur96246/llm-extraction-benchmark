# LLM Extraction Benchmark UI

A results page in plain HTML, CSS and JavaScript. No install or build step.

| File | What it does |
|---|---|
| `index.html` | Page structure and text |
| `style.css` | Colours, fonts, layout |
| `script.js` | Sample data, scoring, tables and filters |
| `results.example.json` | The format your Python script must write |

## Run it

Double-click `index.html`. It shows made-up sample data until you load your own.

## Show your real results

Click **Load results.json**, or save your file as `results.json` in this folder and run:

```
python -m http.server 8000
```

Then open http://localhost:8000. The file loads by itself. This also works on GitHub Pages.

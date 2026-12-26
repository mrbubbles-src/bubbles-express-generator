# {{name}} · {{stage}}

Local Express practice with Node.js {{node}}. Start in `src/server.{{ext}}`.

## Run

- If you skipped installation, run `{{pm}} install` first.
{{#ts}}
- Use `{{pm}} run typecheck` to check your types.
{{/ts}}
{{#db}}
- Copy `.env.example` to `.env` and set `{{dbKey}}` to the URL of a disposable practice database.
{{/db}}

```sh
{{#pg}}
{{dbSteps}}
{{/pg}}
{{pm}} run dev
```

## Try it

{{#minimal}}
Open [the server](http://127.0.0.1:3001/) in a browser. Expect `Hello Express!`.
{{/minimal}}
{{#json}}
```sh
curl -i http://127.0.0.1:3001/notes -H 'Content-Type: application/json' -d '{"title":"First idea"}'
```

Expect `201 Created` and a JSON object with an `id` and the title `First idea`. Open [the list](http://127.0.0.1:3001/notes) in your browser.
{{/json}}

## Your turn

{{exercise}}

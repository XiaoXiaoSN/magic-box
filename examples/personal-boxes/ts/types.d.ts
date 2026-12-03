export declare const manifest: {
  "apiVersion": 1,
  "id": "my-unique-ts",
  "version": "1.0.0",
  "name": "Unique lines · TS",
  "description": "Keep the first occurrence of each nonempty line.",
  "runtime": "ts",
  "entry": "main.ts",
  "defaultInput": "A\na\nB\n::my-unique-ts",
  "tag": "≠",
  "kind": "Transform",
  "params": {
    "ignoreCase": {
      "type": "boolean",
      "label": "Ignore ASCII case",
      "default": true
    }
  },
  "operations": [
    {
      "id": "unique",
      "label": "Unique lines",
      "directive": "my-unique-ts"
    }
  ],
  "templates": {
    "summary": {
      "fields": {
        "count": "number",
        "body": "text"
      },
      "blocks": [
        {
          "type": "text",
          "field": "count",
          "label": "Lines"
        },
        {
          "type": "code",
          "field": "body"
        }
      ]
    }
  },
  "cards": {
    "lines": {
      "title": "Unique lines",
      "view": "template",
      "templateId": "summary"
    }
  }
};

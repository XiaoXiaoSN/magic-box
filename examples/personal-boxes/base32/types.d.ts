export declare const manifest: {
  "apiVersion": 1,
  "id": "my-base32",
  "version": "1.0.0",
  "name": "Base32",
  "description": "Encode UTF-8 or decode Base32.",
  "runtime": "ts",
  "entry": "main.ts",
  "defaultInput": "foo\n::my-base32",
  "tag": "≠",
  "kind": "Encode",
  "params": {},
  "operations": [
    {
      "id": "encode",
      "label": "Encode",
      "directive": "my-base32",
      "aliases": [
        "my-base32encode"
      ]
    },
    {
      "id": "decode",
      "label": "Decode",
      "directive": "my-base32decode"
    }
  ],
  "templates": {},
  "cards": {
    "encoded": {
      "title": "Base32 (Encode)",
      "view": "text",
      "expand": false
    },
    "decoded": {
      "title": "Base32 (Decode)",
      "view": "text",
      "expand": false
    }
  }
};

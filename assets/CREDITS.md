# Credits

Outside designs, icons and fonts used in the app, with their licenses.
Add a line here whenever something from outside the project is added.

## Icons: Lucide 1.91.0

- Source: https://github.com/lucide-icons/lucide (release 1.91.0), https://lucide.dev
- Used: `user`, `calendar`, `arrow-left-right`, `briefcase`, `menu`, `route`, `users`, `message-circle`, `arrow-right`, `x`
- Where: copied into `assets/icons.svg` (only these 10 icons, unchanged drawings)
- License: ISC. `calendar` and `x` are derived from Feather, MIT license.

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

```
The MIT License (MIT) (for the Feather-derived icons: calendar, x)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fonts: Unbounded and DM Sans

- Source: Google Fonts (https://fonts.google.com/specimen/Unbounded,
  https://fonts.google.com/specimen/DM+Sans)
- Where: loaded from Google Fonts in each page's `<head>` (not copied into the project)
- License: SIL Open Font License 1.1 (both)

## PDF.js 6.5.438 (Mozilla)

- Source: npm package `pdfjs-dist` 6.5.438 (https://github.com/mozilla/pdf.js),
  integrity sha512-vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA==
- Used: `legacy/build/pdf.min.mjs` and `pdf.worker.min.mjs`, unchanged
- Where: `vendor/pdfjs-6.5.438/`, loaded only on the import page when a PDF is picked
- License: Apache License 2.0 (full text in `vendor/pdfjs-6.5.438/LICENSE`)

## Made for this project

Drawn by hand for this app from basic shapes (no outside art):

- `assets/logo-mark.svg`: the logo mark (three rising tiles and the player token), also the browser-tab icon
- `assets/board.svg`: the game board on the "finish your Goals Profile" cards
- `assets/empty-classes.svg`: the empty class list on the Goals Profile
- `assets/load-error.svg`: the "couldn't load" cards

The arrows in menus and checkboxes are drawn in `css/styles.css`.
The Canva brand sheet uses only text and basic shapes, no Canva stock graphics.

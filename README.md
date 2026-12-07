# KSAN

A personal operating system for notes, builds and machines. Plain HTML, CSS and JS, no build step.

## Setup
1. Upload everything in this folder to the repo root (`index.html` at the top level).
2. **Settings → Pages:** Deploy from branch **main**, folder **/ (root)**.
3. Open `https://YOUR-USERNAME.github.io/ksan/`.

## Custom domain (Namecheap)
Add your domain in **Settings → Pages**, then in Namecheap **Advanced DNS**:

| Type  | Host | Value |
|-------|------|-------|
| A     | @    | 185.199.108.153 · .109.153 · .110.153 · .111.153 (one record each) |
| CNAME | www  | YOUR-USERNAME.github.io. |

Tick **Enforce HTTPS** once it's available.

## Edit
- `ksan-config.js`: top priority
- `garage-data.js`: vehicles
- `os-data.js`: OS content

Pages republishes in a minute or two after each commit.

> Public repo = every file is public. The sign-in is decoration, not protection.

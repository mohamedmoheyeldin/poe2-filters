# Wiki source

These files are the pages of the [project wiki](https://github.com/mohamedmoheyeldin/poe2filters.com/wiki).
Edit them here, not on the wiki itself: every push to `dev` that changes this folder publishes it
to the wiki (`.github/workflows/wiki.yml`), and an edit made on the wiki's own pages is overwritten
by the next publish.

- One file per page. The file name is the page's address (`Getting-Started.md` is `/wiki/Getting-Started`).
- `Home.md` is the front page, `_Sidebar.md` the menu on every page, `_Footer.md` the line under every page.
- Link to another page by its file name without `.md`: `[FAQ](FAQ)`.
- Pictures are linked from `raw.githubusercontent.com`: the website screenshots in `docs/img/readme/` from `dev` (the newest ones), everything else from `main`. A picture must be on that branch before a page uses it.
- Rules: US English, never "we", release names only (never build numbers), nothing about how the
  Adaptive Filtering engine decides. Link to `docs/` for developer detail in place of copying it.
- This README is not published.
- Don't start a page with a `# Title` line: the wiki already shows the page's name as its title.
